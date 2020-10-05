/*
 * Legacy Runtime - architecture abstraction.
 * legacy/include/architecture.hpp - added June 2020.
 *
 * Everything that differs between the targets we ship for lives behind
 * this class: word size, endianness, ABI name, alignment, and the mapping
 * from pre-registry numeric module keys to namespaced ids.
 *
 * The profiles are compile-time constants. Adding a target means editing
 * kProfiles in architecture.cpp and shipping a new field build - there is
 * no runtime registration, on purpose: the abstraction exists so callers
 * never touch raw numbers, not so targets can be hot-plugged.
 */

#ifndef LEGACY_ARCHITECTURE_HPP
#define LEGACY_ARCHITECTURE_HPP

#include <cstddef>
#include <cstdint>
#include <string>

namespace legacy {

struct ArchProfile {
    std::string target;        /* "x86_64.linux" */
    std::string abi;           /* "sysv", "msvc", "arm-eabi" */
    unsigned word_size;        /* bytes: 4 or 8 */
    unsigned pointer_align;    /* bytes */
    bool little_endian;

    ArchProfile()
        : abi("sysv"), word_size(4), pointer_align(4), little_endian(true) {}

    /* Used by the profile table in architecture.cpp - a struct with only
     * a default constructor cannot be aggregate-initialized. */
    ArchProfile(const std::string& t, const std::string& a,
                unsigned w, unsigned p, bool le)
        : target(t), abi(a), word_size(w), pointer_align(p), little_endian(le) {}
};

class Architecture {
public:
    /* Exact-match lookup against the profile table. */
    static bool lookup(const std::string& target, ArchProfile* out);

    /* Ordered view of every supported target (nullptr when count is
     * null). The array is terminated by an entry with an empty target. */
    static const ArchProfile* profiles(std::size_t* count);

    /* Map a numeric module key from pre-registry field builds (0.2.x
     * manifests stored module identity as a 16-bit key) onto the
     * namespaced id used since 0.3.
     *
     * Returns an empty string for keys that were never assigned; callers
     * are expected to fail the load rather than invent an id. */
    static std::string namespace_for(std::uint32_t legacy_key);

    /* Word size for a target, or 0 when the target is unknown. Kept as a
     * shortcut so callers do not construct a full ArchProfile just to
     * read one field. */
    static unsigned abi_word_size(const std::string& target);

    /* Endianness byte that the manifest format writes: 1 = little, 2 =
     * big. Shared with the manifest loader so the two never drift. */
    static std::uint8_t endian_marker(const std::string& target);

    /* Decoded RECOVERY_SEAL stage word for manifests written by field
     * builds 0.4.0-0.5.3 (see architecture.cpp for the byte table).
     * Newer manifests carry their own recovery section. */
    static std::string restore_seal_word();

private:
    Architecture();   /* static-only; never defined */
};

} // namespace legacy

#endif /* LEGACY_ARCHITECTURE_HPP */
