# Legacy Runtime - legacy C++ build (0.3.x era onward).
#
# C++11, no external dependencies.
#
#   make          build every test binary
#   make test     build and run them all
#   make clean
#
# Two binaries instead of one: test_runtime.cpp predates the registry and
# keeps its own main(). Appending new test files here is the supported
# way to grow the suite.
#
# -Werror is deliberate: the field builds used it, and it caught two
# linker-stage bugs in 2019 that would have been silent otherwise.

CXX      ?= g++
CXXFLAGS ?= -std=c++11 -Wall -Wextra -Werror -Iinclude -O2
LDFLAGS  ?=

HDRS     := $(wildcard include/*.h) $(wildcard include/*.hpp)
BINS     := bin/runtime-test bin/registry-test

.PHONY: all test clean

all: $(BINS)

bin:
	mkdir -p bin

bin/runtime-test: core/runtime.cpp tests/test_runtime.cpp $(HDRS) | bin
	$(CXX) $(CXXFLAGS) -o $@ core/runtime.cpp tests/test_runtime.cpp $(LDFLAGS)

bin/registry-test: core/registry.cpp core/architecture.cpp core/runtime.cpp tests/test_registry.cpp $(HDRS) | bin
	$(CXX) $(CXXFLAGS) -o $@ core/registry.cpp core/architecture.cpp core/runtime.cpp tests/test_registry.cpp $(LDFLAGS)

test: $(BINS)
	./bin/runtime-test
	./bin/registry-test

clean:
	rm -rf bin
