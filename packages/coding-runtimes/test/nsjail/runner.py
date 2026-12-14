"""Send one test request from inside the disposable Runner. Never expose the control port."""
import json
import os
from pathlib import Path
import sys
import urllib.error
import urllib.request

method, path, data = json.load(sys.stdin)
if path == "/v1/runtimes" and method == "POST":
    workspace = Path("/sandbox") / data["runtimeId"]
    workspace.mkdir(mode=0o700)
    os.chown(workspace, 1000, 1000)
    data["workspacePath"] = str(workspace)
request = urllib.request.Request("http://127.0.0.1:8090" + path, method=method,
    data=json.dumps(data).encode() if data is not None else None,
    headers={"authorization": "Bearer " + os.environ["XPERT_NSJAIL_RUNNER_TOKEN"],
             "content-type": "application/json"})
try:
    with urllib.request.urlopen(request, timeout=30) as response:
        print(response.read().decode() or "null")
except urllib.error.HTTPError as error:
    print(json.dumps({"httpError": error.code, "code": json.load(error).get("code")}))
