/*
 * Legacy Runtime - recovery pipeline constants and symbol restoration.
 * legacy/include/recovery.hpp - added October 2020.
 *
 * The recovery pipeline runs once per boot, between link and start. Its
 * job is to reassemble the four stage words a manifest carries in its
 * `recovery` section, decode them, and compare the assembled key against
 * a recorded digest before the runtime is allowed to start.
 *
 * Why words are encoded at all: recovery sections are copied between
 * manifests, diffs, and bug trackers. Plain stage words read as secrets
 * in review; encoded words read as noise. The scheme is intentionally
 * weak - it is obfuscation for manifest hygiene, not cryptography. Do not
 * build anything that needs real secrecy on top of it.
 *
 * This header is the source of truth for:
 *   - stage names and their canonical order (RecoveryStage + the pipeline
 *     table in core/runtime.cpp - kept in sync by hand);
 *   - kArchitectureSeed;
 *   - kExpectedDigest;
 *   - restore_symbol() / seed_byte().
 *
 * The TypeScript restoration (restoration/src/internal/recovery.ts) was
 * supposed to mirror all of this; the seed and digest were never moved
 * out of this header during the port.
 */

#ifndef LEGACY_RECOVERY_HPP
#define LEGACY_RECOVERY_HPP

#include <cstddef>
#include <cstdint>
#include <string>

namespace legacy {

/*
 * Recovery stages. Enum order == canonical pipeline order; the pipeline
 * table in runtime.cpp iterates them in this order when assembling the
 * key. If you reorder anything here, reorder it in both places - there is
 * no test that catches a divergence (tracker item REC-14).
 */
enum RecoveryStage {
    RECOVERY_REBUILD = 0,
    RECOVERY_RECOVERY = 1,
    RECOVERY_SEAL = 2,
    RECOVERY_VERIFY = 3,
    RECOVERY_STAGE_COUNT = 4
};

/* "rebuild" / "recovery" / "seal" / "verify" - implemented in runtime.cpp
 * next to the pipeline table. */
const char* recovery_stage_name(RecoveryStage stage);

/*
 * Seed for stage-word encoding. Fixed when the pipeline was introduced
 * (field build 0.5.0) and never rotated: rotating it would invalidate
 * every recovery section written since, and the sections are archived in
 * bug trackers we do not control.
 *
 * Byte layout: 0x5A17 - high byte 0x5A, low byte 0x17. seed_byte() picks
 * between them by (stage + index) parity; see architecture.cpp.
 */
const std::uint16_t kArchitectureSeed = 0x5A17u;

/*
 * SHA-256, lowercase hex, of the assembled four-word key (stages in
 * pipeline order). Recorded when the 0.5.0 field build was cut; the same
 * value is repeated in the 2025 restoration package's recovery log so
 * reconstructed keys can be checked against it.
 */
const char* const kExpectedDigest =
    "f6de05ca93c1d2af24df9ffb64add7d5340d63b2e1578c72da4f66a5ebfbf69a";

/*
 * Decode an encoded stage word:
 *     plain[i] = encoded[i] ^ seed_byte(stage, i)
 * Length is preserved; non-printable output is the caller's problem
 * (a stage word that decodes to garbage means the seed or the stage
 * index is wrong, which is exactly the failure we want to see loudly).
 */
std::string restore_symbol(RecoveryStage stage,
                           const std::uint8_t* encoded,
                           std::size_t len);

/*
 * Key byte for position (stage, index):
 *     even (stage + index) -> high byte of kArchitectureSeed (0x5A)
 *     odd  (stage + index) -> low  byte of kArchitectureSeed (0x17)
 *
 * The parity includes the stage on purpose: a word moved to a different
 * stage no longer decodes, which is how we noticed a copy-paste in the
 * 0.5.1 manifest audit.
 */
std::uint8_t seed_byte(unsigned stage, std::size_t index);

} // namespace legacy

#endif /* LEGACY_RECOVERY_HPP */
