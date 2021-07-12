/*
 * Legacy Runtime - module registry implementation.
 * legacy/core/registry.cpp - added January 2020.
 *
 * link_order() is a depth-first walk with three colours (white / grey /
 * black). Grey revisits are cycles and abort the whole computation - a
 * half-resolved boot order is worse than none.
 */

#include "registry.hpp"

#include <algorithm>
#include <set>
#include <sstream>

namespace legacy {

namespace {

enum Colour { WHITE = 0, GREY = 1, BLACK = 2 };

} // namespace

ModuleRegistry::ModuleRegistry() : locked_(false) {}

void ModuleRegistry::add_diag(const std::string& line) {
    diag_.push_back(line);
}

namespace {

/*
 * Pre-0.4 module ids -> current ids. The bare names were the whole
 * namespace in 0.2.x manifests; 0.3 introduced the subsystem prefix when
 * the registry made collisions possible for the first time.
 *
 * Migrations are permanent. An id that was ever shipped keeps its mapping
 * even when the module is retired - retired ids resolve to nothing at
 * link time, which is the correct outcome for a manifest that still
 * references them.
 */
struct IdMigration {
    const char* from;
    const char* to;
};

const IdMigration kIdMigrations[] = {
    { "manifest",         "core.manifest"    },
    { "arch",             "core.arch"        },
    { "linker",           "core.linker"      },
    { "diagnostics",      "core.diagnostics" },
    { "vfs",              "io.vfs"           },
    { "net",              "io.net"           },
    { "compat-hooks",     "compat.hooks"     },
    { "compat-symbols",   "compat.symbols"   }
};

const std::size_t kIdMigrationCount =
    sizeof(kIdMigrations) / sizeof(kIdMigrations[0]);

} // namespace

std::string ModuleRegistry::migrate_module_id(const std::string& old_id) {
    for (std::size_t i = 0; i < kIdMigrationCount; ++i) {
        if (old_id == kIdMigrations[i].from) {
            return std::string(kIdMigrations[i].to);
        }
    }
    return old_id;
}

bool ModuleRegistry::register_module(const ModuleSpec& spec) {
    if (locked_) {
        add_diag("register_module: registry locked (link_order already ran)");
        return false;
    }
    if (spec.id.empty()) {
        add_diag("register_module: empty module id");
        return false;
    }

    ModuleSpec migrated = spec;
    const std::string canonical = migrate_module_id(spec.id);
    if (canonical != spec.id) {
        std::ostringstream oss;
        oss << "register_module: migrated legacy id '" << spec.id << "' -> '"
            << canonical << "'";
        add_diag(oss.str());
        migrated.id = canonical;
    }

    if (table_.count(migrated.id) != 0) {
        std::ostringstream oss;
        oss << "register_module: duplicate id '" << migrated.id << "'";
        add_diag(oss.str());
        return false;
    }
    if (migrated.entry.empty() || migrated.entry[0] != '.') {
        add_diag("register_module: entry for '" + migrated.id + "' must be relative");
        return false;
    }

    table_[migrated.id] = migrated;
    order_.push_back(migrated.id);
    return true;
}

const ModuleSpec* ModuleRegistry::find(const std::string& id) const {
    std::map<std::string, ModuleSpec>::const_iterator it = table_.find(id);
    return it == table_.end() ? 0 : &it->second;
}

const ModuleSpec* ModuleRegistry::resolve(const std::string& requirement) const {
    /* Module ids win over provided symbols: an id is unambiguous, a
     * symbol can be provided by more than one module. */
    const ModuleSpec* by_id = find(requirement);
    if (by_id != 0) {
        return by_id;
    }

    const ModuleSpec* builtin_hit = 0;
    const ModuleSpec* external_hit = 0;
    for (std::vector<std::string>::const_iterator it = order_.begin();
         it != order_.end(); ++it) {
        const ModuleSpec& spec = table_.find(*it)->second;
        if (std::find(spec.provides.begin(), spec.provides.end(), requirement) ==
            spec.provides.end()) {
            continue;
        }
        if (spec.builtin) {
            if (builtin_hit == 0) builtin_hit = &spec;
        } else if (external_hit == 0) {
            external_hit = &spec;
        }
    }
    return builtin_hit != 0 ? builtin_hit : external_hit;
}

/*
 * True when `other` is reachable from `id` through requires[]. Used by
 * link_order() only; exposed through the .cpp-local helper below.
 */
bool ModuleRegistry::depends_on(const std::string& id, const std::string& other) const {
    const ModuleSpec* spec = find(id);
    if (spec == 0) {
        return false;
    }
    for (std::vector<std::string>::const_iterator req = spec->requires.begin();
         req != spec->requires.end(); ++req) {
        const ModuleSpec* target = resolve(*req);
        if (target == 0) {
            continue;
        }
        if (target->id == other || depends_on(target->id, other)) {
            return true;
        }
    }
    return false;
}

std::vector<std::string> ModuleRegistry::link_order() {
    if (locked_) {
        add_diag("link_order: already computed");
        return std::vector<std::string>();
    }
    if (order_.empty()) {
        add_diag("link_order: registry is empty");
        return std::vector<std::string>();
    }

    /* Unresolved requirements are hard errors (see header comment). */
    for (std::vector<std::string>::const_iterator it = order_.begin();
         it != order_.end(); ++it) {
        const ModuleSpec& spec = table_.find(*it)->second;
        for (std::vector<std::string>::const_iterator req = spec.requires.begin();
             req != spec.requires.end(); ++req) {
            if (resolve(*req) == 0) {
                std::ostringstream oss;
                oss << "link_order: '" << spec.id << "' requires '" << *req
                     << "' which nothing provides";
                add_diag(oss.str());
                return std::vector<std::string>();
            }
        }
    }

    std::map<std::string, int> colour;
    for (std::vector<std::string>::const_iterator it = order_.begin();
         it != order_.end(); ++it) {
        colour[*it] = WHITE;
    }

    std::vector<std::string> sorted;

    /* Iterative DFS - the field manifests got deep enough that recursion
     * depth became a real argument at code review. */
    struct Frame {
        std::string id;
        std::vector<std::string> pending;
        std::size_t index;
    };

    for (std::vector<std::string>::const_iterator root = order_.begin();
         root != order_.end(); ++root) {
        if (colour[*root] != WHITE) {
            continue;
        }

        std::vector<Frame> stack;
        stack.push_back(Frame{*root, std::vector<std::string>(), 0});
        colour[*root] = GREY;

        while (!stack.empty()) {
            Frame& frame = stack.back();
            if (frame.pending.empty()) {
                const ModuleSpec* spec = find(frame.id);
                if (spec != 0) {
                    frame.pending = spec->requires;
                }
            }

            if (frame.index < frame.pending.size()) {
                const std::string requirement = frame.pending[frame.index++];
                const ModuleSpec* target = resolve(requirement);
                if (target == 0) {
                    continue;   /* guarded above; belt and braces */
                }
                const int c = colour[target->id];
                if (c == GREY) {
                    std::ostringstream oss;
                    oss << "link_order: dependency cycle through '" << target->id << "'";
                    add_diag(oss.str());
                    return std::vector<std::string>();
                }
                if (c == WHITE) {
                    colour[target->id] = GREY;
                    stack.push_back(Frame{target->id, std::vector<std::string>(), 0});
                }
                continue;
            }

            colour[frame.id] = BLACK;
            sorted.push_back(frame.id);
            stack.pop_back();
        }
    }

    /* Reverse of a post-order DFS gives dependencies-first. Registration
     * order is preserved for independent modules because we walk roots in
     * registration order and post-order appends after their subtrees. */
    std::reverse(sorted.begin(), sorted.end());

    /* The reversal above also reverses tie-breaks between independent
     * modules; restore stability by re-sorting with a registration-order
     * key that respects the dependency edges already established. */
    std::vector<std::string> stable;
    std::set<std::string> placed;
    bool progress = true;
    while (stable.size() < sorted.size() && progress) {
        progress = false;
        for (std::vector<std::string>::const_iterator it = order_.begin();
             it != order_.end() && stable.size() < sorted.size(); ++it) {
            if (placed.count(*it) != 0) {
                continue;
            }
            const ModuleSpec* spec = find(*it);
            bool ready = true;
            for (std::vector<std::string>::const_iterator req = spec->requires.begin();
                 req != spec->requires.end() && ready; ++req) {
                const ModuleSpec* target = resolve(*req);
                ready = target != 0 && placed.count(target->id) != 0;
            }
            if (ready) {
                stable.push_back(*it);
                placed.insert(*it);
                progress = true;
            }
        }
    }

    locked_ = true;
    return stable;
}

void ModuleRegistry::reset() {
    table_.clear();
    order_.clear();
    diag_.clear();
    locked_ = false;
}

} // namespace legacy
