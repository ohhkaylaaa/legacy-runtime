/*
 * Legacy Runtime - core runtime interface (0.3.x era).
 * legacy/include/runtime.h
 *
 * Monolithic header from before the registry/architecture split (Jan 2020).
 * Everything the runtime knew about modules lived in this one header:
 * records, the boot stages, and the diagnostics buffer.
 *
 * Kept because the 0.3.1 source snapshot (releases/artifacts) is built
 * against it; the rest of the tree moved on to registry.hpp /
 * architecture.hpp.
 */

#ifndef LEGACY_RUNTIME_H
#define LEGACY_RUNTIME_H

#include <cstdint>
#include <map>
#include <string>
#include <vector>

#include "recovery.hpp"

namespace legacy {

/* Boot stages, in order. See runtime.cpp for the dispatch table. */
enum Stage {
    STAGE_LOAD = 0,
    STAGE_VALIDATE = 1,
    STAGE_LINK = 2,
    STAGE_START = 3,
    STAGE_COUNT = 4
};

const char* stage_name(Stage stage);

struct ModuleRecord {
    std::string id;
    std::string entry;
    std::string version;
    Stage stage;
    std::vector<std::string> provides;
    std::vector<std::string> requires;

    ModuleRecord() : stage(STAGE_LOAD) {}
};

struct Diagnostics {
    std::vector<std::string> lines;

    void add(const std::string& line);
    bool empty() const { return lines.empty(); }
};

/*
 * The runtime. One instance per process; initialize() may only be called
 * once. Modules are registered manually in 0.3 - there is no manifest
 * loader yet, callers push ModuleRecords in boot order.
 */
class Runtime {
public:
    Runtime();

    /* Register a module. Fails (returns false) on duplicate id. */
    bool register_module(const ModuleRecord& record);

    /* Run every stage over every module. Returns false if any module
     * failed; diagnostics carry the reason. */
    bool boot();

    /* Ordered view of the module table (registration order). */
    const std::vector<ModuleRecord>& modules() const { return order_; }

    const ModuleRecord* find(const std::string& id) const;
    const Diagnostics& diagnostics() const { return diag_; }

    /*
     * Recovery section supplied by the loader (field builds parse it out
     * of the manifest; this tree only consumes it). Optional: a runtime
     * booted without recovery words logs a diagnostic and starts anyway.
     *
     * set_recovery_digest() supplies the digest the manifest claims for
     * the assembled key; when present it is compared against
     * kExpectedDigest and a mismatch aborts the boot.
     */
    bool set_recovery_word(RecoveryStage stage, const std::string& encoded);
    bool set_recovery_digest(const std::string& digest);

    void shutdown();

private:
    bool run_stage(Stage stage);
    bool stage_validate(const ModuleRecord& record);
    bool stage_link(const ModuleRecord& record);
    bool run_recovery();

    std::map<std::string, ModuleRecord> table_;
    std::vector<std::string> order_;
    std::map<int, std::string> recovery_words_;
    std::string recovery_digest_;
    Diagnostics diag_;
    bool booted_;
    bool shut_down_;
};

} // namespace legacy

#endif /* LEGACY_RUNTIME_H */
