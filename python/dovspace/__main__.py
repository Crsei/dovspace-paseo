"""Use the same profile and JSON command channel as Node."""

import subprocess
import sys
from . import _ROOT, _NODE

if __name__ == "__main__":
    raise SystemExit(subprocess.call([*_NODE, *sys.argv[1:]], cwd=_ROOT))
