"""A deterministic Messages endpoint on the CLI's own isolated loopback."""
import hashlib
import http.server
import json
from pathlib import Path
import shlex
import subprocess
import sys
import threading

mode, invocation_id, expected, *command = sys.argv[1:]
directory = Path("/workspace/.agent-invocations") / invocation_id
steps = []


class Messages(http.server.BaseHTTPRequestHandler):
    def log_message(self, *args):
        pass

    def do_POST(self):
        body = self.rfile.read(int(self.headers["content-length"]))
        key = self.headers.get("x-api-key", "").encode()
        if not key or hashlib.sha256(key).hexdigest() != expected or key in body:
            return self.send_error(401)
        if self.path.startswith("/v1/messages/count_tokens"):
            self.send_response(200)
            self.send_header("Content-Type", "application/json")
            self.end_headers()
            self.wfile.write(b'{"input_tokens":50}')
            return
        if not self.path.startswith("/v1/messages"):
            return self.send_error(404)
        request = json.loads(body)
        prompt = str(request["messages"])
        tools = {tool["name"] for tool in request.get("tools", [])}
        if (invocation_id not in prompt or "literal $(exit 85)" not in prompt or
                tools != {"Read", "Edit", "Bash"} or not request["stream"]):
            return self.send_error(400)
        step = len(steps)
        steps.append(step)
        if step == 0:
            (directory / "connected").write_text("ok")
        if mode in ("cancel", "loss"):
            threading.Event().wait(90)
            return
        self.send_response(200)
        self.send_header("Content-Type", "text/event-stream")
        self.end_headers()

        def emit(event, **data):
            payload = json.dumps(dict(type=event, **data))
            self.wfile.write(f"event: {event}\ndata: {payload}\n\n".encode())
            self.wfile.flush()

        emit("message_start", message=dict(id=f"msg_{step}", type="message", role="assistant",
             model=request["model"], content=[], stop_reason=None, stop_sequence=None,
             usage=dict(input_tokens=20, output_tokens=1)))
        use_tool = mode == "deliver" and step == 0
        if use_tool:
            result = json.dumps(dict(schemaVersion=1, invocationId=invocation_id,
                                decision="completed", summary="checked", evidence=["check.txt"]))
            outputs = {"bundle.txt": "candidate", "report.md": "CLI handoff", "check.txt": "verified", "result.json": result}
            script = " && ".join(f"printf %s {shlex.quote(text)} > {shlex.quote(str(directory / name))}"
                                 for name, text in outputs.items())
            emit("content_block_start", index=0, content_block=dict(type="tool_use", id="toolu_1", name="Bash", input={}))
            emit("content_block_delta", index=0, delta=dict(type="input_json_delta",
                 partial_json=json.dumps(dict(command=script, description="Write handoff files"))))
        else:
            emit("content_block_start", index=0, content_block=dict(type="text", text=""))
            emit("content_block_delta", index=0, delta=dict(type="text_delta", text="Completed"))
        emit("content_block_stop", index=0)
        emit("message_delta", delta=dict(stop_reason="tool_use" if use_tool else "end_turn",
             stop_sequence=None), usage=dict(output_tokens=30))
        emit("message_stop")


server = http.server.ThreadingHTTPServer(("127.0.0.1", 0), Messages)
threading.Thread(target=server.serve_forever, daemon=True).start()
# The provider clears inherited variables using env -i. Only this test inserts a loopback endpoint.
assert command[:2] == ["/usr/bin/env", "-i"]
command.insert(2, f"ANTHROPIC_BASE_URL=http://127.0.0.1:{server.server_port}")
sys.exit(subprocess.call(command))
