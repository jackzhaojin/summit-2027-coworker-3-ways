#!/usr/bin/env bash
set -eu
python3 "$(dirname "$0")/../make_fixture.py" stage-and-rehearse .
