#!/bin/bash

# Navigate to project directory
cd "$(dirname "$0")"

echo "========================================="
echo "  BigQuery Release Notes Radar Launcher"
echo "========================================="

# Check virtual environment
if [ ! -d ".venv" ]; then
    echo "Creating python virtual environment..."
    python3 -m venv .venv
fi

# Activate virtual environment
source .venv/bin/activate

# Install dependencies
echo "Ensuring dependencies are installed..."
pip install -q Flask requests beautifulsoup4

# Start server
echo "Starting Flask web application..."
echo "Open your browser at: http://127.0.0.1:5001"
echo "Press Ctrl+C to stop the server."
echo "-----------------------------------------"

python app.py
