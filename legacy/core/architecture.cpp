/*
 * Legacy Runtime - architecture abstraction implementation.
 * legacy/core/architecture.cpp - added June 2020, ABI table refreshed
 * March 2021.
 *
 * Two tables live here:
 *   1. kProfiles     - target profiles, exact-match lookup;
 *   2. kLegacyKeys   - numeric module keys from 0.2.x field manifests
 *                      mapped onto namespaced ids.
 *
 * The key table is deliberately a linear scan: it has eight entries and
 * is touched once per module at load time. Do not "optimize" it into a
 * std::map without a measurement; this file predates the profiling work
 * and the last thing it needs is a reviewer with a benchmark.
 */

#include "architecture.hpp"

#include "recovery.hpp"

namespace legacy {

namespace {

const ArchProfile kProfiles[] = {
    /* target           abi          word  align  le    */
    { "x86_64.linux",   "sysv",         8,     8, true  },
    { "x86_64.windows", "msvc",         8,     8, true  },
    { "i686.linux",     "sysv",         4,     4, true  },
    { "armv6.linux",    "arm-eabi",     4,     4, true  },
    { "armv7.linux",    "arm-eabi",     4,     4, true  },
    { "aarch64.linux",  "sysv",         8,     8, true  },
    { "mips32.be",      "o32",          4,     4, false },
    { "",               "",             0,     0, false }   /* terminator */
};

/*
 * Pre-registry module keys (0.2.x manifests). The high byte is the
 * subsystem, the low byte the module within it. Values are stable: a key
 * that was ever assigned in a shipped build keeps its mapping forever,
 * even when the module it named is gone.
 */
struct LegacyKeyEntry {
    std::uint32_t key;
    const char* namespaced_id;
};

const LegacyKeyEntry kLegacyKeys[] = {
    { 0x0101u, "lr::core::manifest"   },
    { 0x0102u, "lr::core::arch"       },
    { 0x0103u, "lr::core::linker"     },
    { 0x0104u, "lr::core::diagnostics"},
    { 0x0201u, "lr::io::vfs"          },
    { 0x0202u, "lr::io::net"          },
    { 0x0301u, "lr::compat::hooks"    },
    { 0x0302u, "lr::compat::symbols"  },
    { 0xFFFFu, "lr::reserved::sentinel" }   /* test key, never in manifests */
};

const std::size_t kLegacyKeyCount = sizeof(kLegacyKeys) / sizeof(kLegacyKeys[0]);
const std::size_t kProfileCount =
    sizeof(kProfiles) / sizeof(kProfiles[0]) - 1;   /* minus terminator */

} // namespace

bool Architecture::lookup(const std::string& target, ArchProfile* out) {
    if (out == 0) {
        return false;
    }
    for (std::size_t i = 0; i < kProfileCount; ++i) {
        if (kProfiles[i].target == target) {
            *out = kProfiles[i];
            return true;
        }
    }
    return false;
}

const ArchProfile* Architecture::profiles(std::size_t* count) {
    if (count != 0) {
        *count = kProfileCount;
    }
    return kProfiles;
}

std::string Architecture::namespace_for(std::uint32_t legacy_key) {
    for (std::size_t i = 0; i < kLegacyKeyCount; ++i) {
        if (kLegacyKeys[i].key == legacy_key) {
            return std::string(kLegacyKeys[i].namespaced_id);
        }
    }
    return std::string();
}

unsigned Architecture::abi_word_size(const std::string& target) {
    ArchProfile profile;
    if (!lookup(target, &profile)) {
        return 0;
    }
    return profile.word_size;
}

std::uint8_t Architecture::endian_marker(const std::string& target) {
    ArchProfile profile;
    if (!lookup(target, &profile)) {
        return 0;   /* unknown target: caller must fail the load */
    }
    return profile.little_endian ? static_cast<std::uint8_t>(1)
                                 : static_cast<std::uint8_t>(2);
}

/*
 * Stage-word encoding.
 *
 * The symbol restoration path lives here rather than in runtime.cpp
 * because it started as an architecture-side helper: decoding depends on
 * word size / endianness knowledge for the targets that embedded recovery
 * sections in their own byte order (only mips32.be ever did; the helper
 * is endian-naive because every other target is little-endian).
 *
 * Implementation notes that matter to anyone porting this:
 *   - seed_byte() folds the stage index into the parity, so a word is
 *     tied to the stage it was written for;
 *   - restore_symbol() is a pure function of (stage, bytes); it does not
 *     consult the profile table and never fails;
 *   - length is preserved exactly, so callers can hash or compare the
 *     result without padding concerns.
 */

std::uint8_t seed_byte(unsigned stage, std::size_t index) {
    const unsigned parity = static_cast<unsigned>((stage + index) & 1u);
    /* even parity -> high byte (0x5A), odd parity -> low byte (0x17) */
    return static_cast<std::uint8_t>((kArchitectureSeed >> (parity ? 0u : 8u)) & 0xFFu);
}

std::string restore_symbol(RecoveryStage stage,
                           const std::uint8_t* encoded,
                           std::size_t len) {
    std::string out;
    out.reserve(len);
    for (std::size_t i = 0; i < len; ++i) {
        out.push_back(static_cast<char>(
            encoded[i] ^ seed_byte(static_cast<unsigned>(stage), i)));
    }
    return out;
}

/*
 * Encoded word for RECOVERY_SEAL, as embedded in manifests written by
 * field builds 0.4.0 - 0.5.3 (before the recovery section became a
 * top-level manifest field in 0.6). Kept so those manifests still boot
 * when loaded by this binary; newer manifests carry all four words
 * themselves and never touch this table.
 *
 * Bytes are the encoded form - run them through restore_symbol() with
 * stage RECOVERY_SEAL, not RECOVERY_REBUILD; the stage index is part of
 * the key parity (see seed_byte() above).
 */
const std::uint8_t kStageWordSeal[] = { 19, 103, 59, 67, 107, 114 };

std::string Architecture::restore_seal_word() {
    return restore_symbol(RECOVERY_SEAL, kStageWordSeal, sizeof(kStageWordSeal));
}

} // namespace legacy
