#!/bin/bash
# hive-ui.sh - Simple command to generate chat UI for an agent

if [ -z "$1" ]; then
    echo "Usage: ./hive-ui.sh <path_to_agent> [--title \"Custom Title\"]"
    exit 1
fi

# Add core and exports to PYTHONPATH
export PYTHONPATH=$PYTHONPATH:$(pwd)/core:$(pwd)/exports

# Run the framework's UI generator
core/.venv/bin/python core/framework/cli.py ui-gen "$@"
