/*
 * Legacy Runtime - module registry.
 * legacy/include/registry.hpp - added January 2020.
 *
 * Replaces the ad-hoc table inside Runtime (runtime.h) with a registry
 * that owns dependency resolution. The runtime keeps its boot stages; the
 * registry decides *what order* they run in and refuses to link a graph
 * with a cycle.
 *
 * Difference from the 0.3 behavior (deliberate, breaking):
 *   - requirements may name a module id ("core.manifest") in addition to
 *     a provided symbol ("manifest.read"); both resolve against the same
 *     graph;
 *   - unknown requirements are a hard error, matching the position the
 *     parser experiment took in 2019 (see experiments/parser/NOTES-1908.md,
 *     decision 2 - the two behaviors were never reconciled);
 *   - register_module() locks the table once link_order() has been called.
 */

#ifndef LEGACY_REGISTRY_HPP
#define LEGACY_REGISTRY_HPP

#include <map>
#include <string>
#include <vector>

namespace legacy {

struct ModuleSpec {
    std::string id;
    std::string entry;
    std::string version;
    std::vector<std::string> provides;
    std::vector<std::string> requires;
    bool builtin;

    ModuleSpec() : builtin(false) {}
};

class ModuleRegistry {
public:
    ModuleRegistry();

    /* Register a module. Fails on empty id, duplicate id, or once the
     * table is locked (i.e. after link_order() succeeded).
     *
     * Pre-0.4 ids ("manifest", "vfs", ...) are migrated automatically via
     * migrate_module_id(); the diagnostic records when that happened. */
    bool register_module(const ModuleSpec& spec);

    /* Map a pre-0.4 module id onto its current form. Returns the input
     * unchanged when no migration applies, so callers can use it as a
     * filter without special-casing unknown ids. Unknown ids are *not*
     * an error here: the registry has no opinion about ids it has never
     * seen, only about ids it has already stored. */
    static std::string migrate_module_id(const std::string& old_id);

    /* Resolve a requirement string: module id first, then provided
     * symbol. Returns 0 when nothing matches. */
    const ModuleSpec* resolve(const std::string& requirement) const;

    /* Compute a boot order over the registered graph.
     *
     * Returns an empty vector on failure and appends a reason to
     * diagnostics(). On success the registry locks: further registration
     * is rejected until reset().
     *
     * Ordering rules:
     *   1. every requirement precedes its dependent;
     *   2. otherwise registration order (stable - ties keep the order in
     *      which the modules were registered, which is what the manifest
     *      loader relies on);
     *   3. builtins resolve before externals when both would satisfy a
     *      requirement. */
    std::vector<std::string> link_order();

    const ModuleSpec* find(const std::string& id) const;
    std::size_t size() const { return order_.size(); }
    bool locked() const { return locked_; }

    /* Unlock and forget everything. Exists so the tests can reuse one
     * registry object; the runtime never calls it. */
    void reset();

    const std::vector<std::string>& diagnostics() const { return diag_; }

private:
    bool depends_on(const std::string& id, const std::string& other) const;
    void add_diag(const std::string& line);

    std::map<std::string, ModuleSpec> table_;   /* keyed by id */
    std::vector<std::string> order_;            /* registration order */
    std::vector<std::string> diag_;
    bool locked_;
};

} // namespace legacy

#endif /* LEGACY_REGISTRY_HPP */
