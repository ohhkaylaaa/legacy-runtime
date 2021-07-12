/*
 * Legacy Runtime - registry tests.
 * legacy/tests/test_registry.cpp - added January 2020.
 */

#include "../include/registry.hpp"

#include <cstdio>
#include <string>
#include <vector>

static int failures = 0;

#define CHECK(cond)                                                          \
    do {                                                                     \
        if (!(cond)) {                                                       \
            std::printf("FAIL %s:%d: %s\n", __FILE__, __LINE__, #cond);      \
            failures += 1;                                                   \
        }                                                                    \
    } while (0)

using legacy::ModuleRegistry;
using legacy::ModuleSpec;

static ModuleSpec make_spec(const std::string& id,
                            const std::string& provides_one,
                            const std::string& requires_one) {
    ModuleSpec spec;
    spec.id = id;
    spec.entry = "./modules/" + id + ".cpp";
    spec.version = "0.4.0";
    if (!provides_one.empty()) {
        spec.provides.push_back(provides_one);
    }
    if (!requires_one.empty()) {
        spec.requires.push_back(requires_one);
    }
    return spec;
}

static int index_of(const std::vector<std::string>& v, const std::string& s) {
    for (std::size_t i = 0; i < v.size(); ++i) {
        if (v[i] == s) return static_cast<int>(i);
    }
    return -1;
}

static void test_registration_and_lookup() {
    ModuleRegistry reg;
    CHECK(reg.register_module(make_spec("core.manifest", "manifest.read", "")));
    CHECK(!reg.register_module(make_spec("core.manifest", "manifest.read", "")));
    CHECK(reg.size() == 1);

    CHECK(reg.find("core.manifest") != 0);
    CHECK(reg.resolve("manifest.read") != 0);
    CHECK(reg.resolve("manifest.write") == 0);
}

static void test_link_order_dependencies_first() {
    ModuleRegistry reg;
    /* registered in the "wrong" order on purpose */
    CHECK(reg.register_module(make_spec("core.linker", "module.link", "manifest.read")));
    CHECK(reg.register_module(make_spec("core.manifest", "manifest.read", "")));
    CHECK(reg.register_module(make_spec("core.arch", "arch.detect", "")));

    std::vector<std::string> order = reg.link_order();
    CHECK(order.size() == 3);
    CHECK(index_of(order, "core.manifest") < index_of(order, "core.linker"));
    CHECK(index_of(order, "core.arch") < index_of(order, "core.linker"));
    CHECK(reg.locked());

    /* locked after link_order */
    CHECK(!reg.register_module(make_spec("late.module", "", "")));
}

static void test_builtin_wins_over_external() {
    ModuleRegistry reg;

    ModuleSpec external = make_spec("thirdparty.linker", "module.link", "");
    CHECK(reg.register_module(external));

    ModuleSpec builtin = make_spec("core.linker", "module.link", "");
    builtin.builtin = true;
    CHECK(reg.register_module(builtin));

    const ModuleSpec* hit = reg.resolve("module.link");
    CHECK(hit != 0);
    CHECK(hit->id == "core.linker");
}

static void test_unknown_requirement_is_hard_error() {
    ModuleRegistry reg;
    CHECK(reg.register_module(make_spec("core.linker", "module.link", "manifest.read")));
    std::vector<std::string> order = reg.link_order();
    CHECK(order.empty());
    CHECK(!reg.diagnostics().empty());
    CHECK(!reg.locked());   /* failed link_order must not lock the table */
}

static void test_cycle_detected() {
    ModuleRegistry reg;
    CHECK(reg.register_module(make_spec("a", "a.provides", "b")));
    CHECK(reg.register_module(make_spec("b", "b.provides", "a")));

    std::vector<std::string> order = reg.link_order();
    CHECK(order.empty());
    bool found_cycle = false;
    for (std::size_t i = 0; i < reg.diagnostics().size(); ++i) {
        if (reg.diagnostics()[i].find("cycle") != std::string::npos) {
            found_cycle = true;
        }
    }
    CHECK(found_cycle);
}

static void test_reset_unlocks() {
    ModuleRegistry reg;
    CHECK(reg.register_module(make_spec("core.manifest", "manifest.read", "")));
    CHECK(reg.link_order().size() == 1);
    reg.reset();
    CHECK(!reg.locked());
    CHECK(reg.size() == 0);
    CHECK(reg.register_module(make_spec("core.manifest", "manifest.read", "")));
}

static void test_legacy_id_migration() {
    /* pre-0.4 ids are rewritten on registration */
    CHECK(ModuleRegistry::migrate_module_id("manifest") == "core.manifest");
    CHECK(ModuleRegistry::migrate_module_id("vfs") == "io.vfs");

    /* unknown ids pass through untouched - the registry has no opinion */
    CHECK(ModuleRegistry::migrate_module_id("thirdparty.thing") ==
          "thirdparty.thing");

    ModuleRegistry reg;
    ModuleSpec old_style = make_spec("manifest", "manifest.read", "");
    CHECK(reg.register_module(old_style));
    CHECK(reg.find("core.manifest") != 0);       /* stored under new id */
    CHECK(reg.find("manifest") == 0);            /* old id is gone */
    CHECK(reg.size() == 1);

    /* the migration is recorded, not silent */
    bool recorded = false;
    for (std::size_t i = 0; i < reg.diagnostics().size(); ++i) {
        if (reg.diagnostics()[i].find("migrated legacy id") != std::string::npos) {
            recorded = true;
        }
    }
    CHECK(recorded);

    /* migrating twice must not collide: registering the new id directly
     * after the old one is a duplicate, and says so */
    CHECK(!reg.register_module(make_spec("core.manifest", "manifest.read", "")));
}

int main() {
    test_registration_and_lookup();
    test_link_order_dependencies_first();
    test_builtin_wins_over_external();
    test_unknown_requirement_is_hard_error();
    test_cycle_detected();
    test_reset_unlocks();
    test_legacy_id_migration();

    if (failures == 0) {
        std::printf("ok - all registry tests passed\n");
        return 0;
    }
    std::printf("%d check(s) failed\n", failures);
    return 1;
}
