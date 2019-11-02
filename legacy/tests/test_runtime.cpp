/*
 * Legacy Runtime - runtime tests (0.3.x era).
 * legacy/tests/test_runtime.cpp
 *
 * Tiny assert harness: each check prints on failure and the process exits
 * with the failure count. No test framework - this predates the CMake
 * build and was never migrated.
 */

#include "../include/runtime.h"

#include <cstdio>
#include <string>

static int failures = 0;

#define CHECK(cond)                                                          \
    do {                                                                     \
        if (!(cond)) {                                                       \
            std::printf("FAIL %s:%d: %s\n", __FILE__, __LINE__, #cond);      \
            failures += 1;                                                   \
        }                                                                    \
    } while (0)

using legacy::ModuleRecord;
using legacy::Runtime;
using legacy::STAGE_START;
using legacy::STAGE_VALIDATE;

static ModuleRecord make_module(const std::string& id,
                                const std::string& version,
                                const std::string& provides_one) {
    ModuleRecord record;
    record.id = id;
    record.entry = "./" + id + ".so";
    record.version = version;
    if (!provides_one.empty()) {
        record.provides.push_back(provides_one);
    }
    return record;
}

static void test_register_and_find() {
    Runtime rt;
    ModuleRecord a = make_module("core.manifest", "0.3.1", "manifest.read");
    CHECK(rt.register_module(a));
    CHECK(rt.find("core.manifest") != 0);
    CHECK(rt.find("core.arch") == 0);

    /* duplicate id is rejected and does not corrupt the table */
    CHECK(!rt.register_module(a));
    CHECK(rt.modules().size() == 1);
}

static void test_bad_entry_rejected() {
    Runtime rt;
    ModuleRecord bad;
    bad.id = "bad.entry";
    bad.entry = "/absolute/path.so";   /* must be relative */
    bad.version = "0.1.0";
    CHECK(!rt.register_module(bad));
    CHECK(rt.find("bad.entry") == 0);
}

static void test_boot_success() {
    Runtime rt;
    CHECK(rt.register_module(make_module("core.manifest", "0.3.1", "manifest.read")));

    ModuleRecord linker = make_module("core.linker", "0.3.1", "module.link");
    linker.requires.push_back("manifest.read");
    CHECK(rt.register_module(linker));

    CHECK(rt.boot());
    CHECK(rt.diagnostics().empty());
    CHECK(rt.find("core.linker")->stage == STAGE_START);

    rt.shutdown();
    CHECK(rt.find("core.linker")->stage == legacy::STAGE_LOAD);
}

static void test_boot_missing_requirement() {
    Runtime rt;
    ModuleRecord linker = make_module("core.linker", "0.3.1", "module.link");
    linker.requires.push_back("manifest.read");   /* nobody provides it */
    CHECK(rt.register_module(linker));
    CHECK(!rt.boot());
    CHECK(!rt.diagnostics().empty());
}

static void test_boot_missing_version() {
    Runtime rt;
    ModuleRecord no_version = make_module("core.thing", "", "");
    CHECK(rt.register_module(no_version));
    CHECK(!rt.boot());
    CHECK(rt.diagnostics().lines[0].find("no version") != std::string::npos);
}

static void test_double_boot_rejected() {
    Runtime rt;
    CHECK(rt.register_module(make_module("core.manifest", "0.3.1", "manifest.read")));
    CHECK(rt.boot());
    CHECK(!rt.boot());
}

int main() {
    test_register_and_find();
    test_bad_entry_rejected();
    test_boot_success();
    test_boot_missing_requirement();
    test_boot_missing_version();
    test_double_boot_rejected();

    if (failures == 0) {
        std::printf("ok - all runtime tests passed\n");
        return 0;
    }
    std::printf("%d check(s) failed\n", failures);
    return 1;
}
