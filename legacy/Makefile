# Legacy Runtime - legacy C++ build (0.3.x era).
#
# C++11, no external dependencies.
#
#   make          build bin/legacy-runtime-test
#   make test     build and run it
#   make clean
#
# Sources are listed explicitly; new translation units get appended to SRC
# and headers to HDRS.
#
# -Werror is deliberate: the field builds used it, and it caught two
# linker-stage bugs in 2019 that would have been silent otherwise.

CXX      ?= g++
CXXFLAGS ?= -std=c++11 -Wall -Wextra -Werror -Iinclude -O2
LDFLAGS  ?=

SRC      := core/runtime.cpp
HDRS     := include/runtime.h
TEST_BIN := bin/legacy-runtime-test
TEST_SRC := tests/test_runtime.cpp

.PHONY: all test clean

all: $(TEST_BIN)

bin:
	mkdir -p bin

$(TEST_BIN): $(SRC) $(TEST_SRC) $(HDRS) | bin
	$(CXX) $(CXXFLAGS) -o $@ $(SRC) $(TEST_SRC) $(LDFLAGS)

test: $(TEST_BIN)
	./$(TEST_BIN)

clean:
	rm -rf bin
