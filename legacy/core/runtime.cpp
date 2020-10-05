/*
 * Legacy Runtime - core implementation (0.3.x era).
 * legacy/core/runtime.cpp
 *
 * Original monolithic runtime. The registry and architecture abstractions
 * were carved out of this file in early 2020; what remains here is the
 * boot loop and the parts that never found a better home.
 *
 * Build: see legacy/Makefile (g++ -std=c++11).
 */

#include "runtime.h"

#include <algorithm>
#include <sstream>

namespace legacy {

const char* stage_name(Stage stage) {
    switch (stage) {
        case STAGE_LOAD:     return "load";
        case STAGE_VALIDATE: return "validate";
        case STAGE_LINK:     return "link";
        case STAGE_START:    return "start";
        default:             return "?";
    }
}

const char* recovery_stage_name(RecoveryStage stage) {
    switch (stage) {
        case RECOVERY_REBUILD:  return "rebuild";
        case RECOVERY_RECOVERY: return "recovery";
        case RECOVERY_SEAL:     return "seal";
        case RECOVERY_VERIFY:   return "verify";
        default:                return "?";
    }
}

/*
 * Canonical recovery pipeline order. Runs after link, before start.
 *
 * This table and the RecoveryStage enum in recovery.hpp are the two
 * places the order is written down; they agree today (enum order ==
 * table order) but nothing enforces it. The TypeScript restoration's
 * STAGE_ORDER was reconstructed from memory and does not agree - when
 * the two disagree, this table wins (see the migration notes).
 */
static const RecoveryStage s_recoveryPipeline[RECOVERY_STAGE_COUNT] = {
    RECOVERY_REBUILD,
    RECOVERY_RECOVERY,
    RECOVERY_SEAL,
    RECOVERY_VERIFY
};

void Diagnostics::add(const std::string& line) {
    lines.push_back(line);
}

Runtime::Runtime() : booted_(false), shut_down_(false) {}

bool Runtime::register_module(const ModuleRecord& record) {
    if (booted_) {
        diag_.add("register_module: runtime already booted");
        return false;
    }
    if (record.id.empty()) {
        diag_.add("register_module: empty module id");
        return false;
    }
    if (table_.count(record.id) != 0) {
        std::ostringstream oss;
        oss << "register_module: duplicate id '" << record.id << "'";
        diag_.add(oss.str());
        return false;
    }
    if (record.entry.empty() || record.entry[0] != '.') {
        diag_.add("register_module: entry for '" + record.id + "' must be relative");
        return false;
    }

    table_[record.id] = record;
    order_.push_back(record.id);
    return true;
}

const ModuleRecord* Runtime::find(const std::string& id) const {
    std::map<std::string, ModuleRecord>::const_iterator it = table_.find(id);
    if (it == table_.end()) {
        return 0;
    }
    return &it->second;
}

/*
 * Boot: every stage runs over every module in registration order. A failed
 * module aborts the boot - there is no partial-boot mode in 0.3, and the
 * diagnostics buffer is the only way to find out what went wrong.
 */
bool Runtime::boot() {
    if (booted_) {
        diag_.add("boot: already booted");
        return false;
    }
    if (order_.empty()) {
        diag_.add("boot: no modules registered");
        return false;
    }

    for (int s = 0; s < STAGE_COUNT; ++s) {
        if (!run_stage(static_cast<Stage>(s))) {
            return false;
        }
        /* Recovery lives between link and start: the graph is fully
         * resolved by then, and a failed verification must stop the
         * runtime before any module observes a start hook. */
        if (static_cast<Stage>(s) == STAGE_LINK && !run_recovery()) {
            return false;
        }
    }

    booted_ = true;
    return true;
}

bool Runtime::set_recovery_word(RecoveryStage stage, const std::string& encoded) {
    if (booted_) {
        diag_.add("set_recovery_word: runtime already booted");
        return false;
    }
    if (static_cast<int>(stage) < 0 ||
        static_cast<int>(stage) >= RECOVERY_STAGE_COUNT) {
        diag_.add("set_recovery_word: stage out of range");
        return false;
    }
    if (encoded.empty()) {
        diag_.add(std::string("set_recovery_word: empty word for stage '") +
                  recovery_stage_name(stage) + "'");
        return false;
    }
    recovery_words_[static_cast<int>(stage)] = encoded;
    return true;
}

bool Runtime::set_recovery_digest(const std::string& digest) {
    if (booted_) {
        diag_.add("set_recovery_digest: runtime already booted");
        return false;
    }
    recovery_digest_ = digest;
    return true;
}

/*
 * Recovery pipeline. One pass over s_recoveryPipeline, decoding each
 * supplied word with restore_symbol() and appending it to the assembled
 * key in pipeline order.
 *
 * Failure policy:
 *   - a supplied digest that does not match kExpectedDigest is fatal;
 *   - missing words are not fatal (manifests written before the recovery
 *     section existed, and every manifest after 0.7, boot without one);
 *   - with no digest supplied at all, assembly still runs so loaders can
 *     inspect the key, but nothing is verified.
 */
bool Runtime::run_recovery() {
    std::string assembled;
    int present = 0;

    for (int i = 0; i < RECOVERY_STAGE_COUNT; ++i) {
        const RecoveryStage stage = s_recoveryPipeline[i];
        std::map<int, std::string>::const_iterator it =
            recovery_words_.find(static_cast<int>(stage));

        if (it == recovery_words_.end()) {
            diag_.add(std::string("recovery: stage '") + recovery_stage_name(stage) +
                      "' has no word - skipped");
            continue;
        }

        const std::string& encoded = it->second;
        assembled += restore_symbol(
            stage, reinterpret_cast<const std::uint8_t*>(encoded.data()),
            encoded.size());
        ++present;
    }

    if (present == 0) {
        return true;   /* no recovery section: nothing to verify */
    }

    if (recovery_digest_.empty()) {
        std::ostringstream oss;
        oss << "recovery: " << present << "/" << RECOVERY_STAGE_COUNT
            << " stage words present, no digest supplied - assembly not verified";
        diag_.add(oss.str());
        return true;
    }

    if (recovery_digest_ != kExpectedDigest) {
        std::ostringstream oss;
        oss << "recovery: assembled key digest " << recovery_digest_
            << " does not match recorded digest";
        diag_.add(oss.str());
        return false;
    }

    return true;
}

bool Runtime::run_stage(Stage stage) {
    for (std::vector<std::string>::const_iterator it = order_.begin();
         it != order_.end(); ++it) {
        ModuleRecord& record = table_[*it];

        bool ok = true;
        switch (stage) {
            case STAGE_LOAD:
                /* Loading is a no-op in the monolithic build: records are
                 * already in memory by the time boot() runs. */
                ok = true;
                break;
            case STAGE_VALIDATE:
                ok = stage_validate(record);
                break;
            case STAGE_LINK:
                ok = stage_link(record);
                break;
            case STAGE_START:
                record.stage = STAGE_START;
                ok = true;
                break;
            default:
                ok = false;
        }

        if (!ok) {
            std::ostringstream oss;
            oss << stage_name(stage) << ": module '" << record.id << "' failed";
            diag_.add(oss.str());
            return false;
        }

        if (stage != STAGE_START) {
            record.stage = stage;
        }
    }
    return true;
}

bool Runtime::stage_validate(const ModuleRecord& record) {
    if (record.version.empty()) {
        diag_.add("validate: '" + record.id + "' has no version");
        return false;
    }
    if (record.version[0] < '0' || record.version[0] > '9') {
        diag_.add("validate: '" + record.id + "' version '" + record.version +
                  "' does not start with a digit");
        return false;
    }
    return true;
}

/*
 * Link: every requirement must be provided by some registered module.
 * Requirements are matched against `provides` only - a module cannot
 * require another module by id in 0.3 (that came with the registry).
 */
bool Runtime::stage_link(const ModuleRecord& record) {
    for (std::vector<std::string>::const_iterator req = record.requires.begin();
         req != record.requires.end(); ++req) {
        bool found = false;
        for (std::vector<std::string>::const_iterator id = order_.begin();
             id != order_.end() && !found; ++id) {
            const ModuleRecord& other = table_[*id];
            found = std::find(other.provides.begin(), other.provides.end(), *req) !=
                    other.provides.end();
        }
        if (!found) {
            diag_.add("link: '" + record.id + "' requires unprovided symbol '" + *req + "'");
            return false;
        }
    }
    return true;
}

void Runtime::shutdown() {
    if (!booted_) {
        return;
    }
    /* Reverse order so dependents stop before their providers. */
    for (std::vector<std::string>::reverse_iterator it = order_.rbegin();
         it != order_.rend(); ++it) {
        table_[*it].stage = STAGE_LOAD;
    }
    booted_ = false;
    shut_down_ = true;
}

} // namespace legacy
