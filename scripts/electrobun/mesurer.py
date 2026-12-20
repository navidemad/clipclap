"""Comparer les deux moteurs avec le même build du Studio et le pont de démonstration."""

import contextlib
import ctypes
import json
import os
import queue
import re
import secrets
import statistics
import subprocess
import sys
import tarfile
import tempfile
import threading
import time
import zipfile
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path

import imageio_ffmpeg
import psutil
import zstandard

HERE = Path(__file__).resolve().parent
ROOT = HERE.parents[1]
STUDIO = ROOT / ".output/studio"
MAC = sys.platform == "darwin"
SHOW = "--ouvrir" in sys.argv
events = queue.Queue()
token = ""
types = {
    ".css": "text/css",
    ".js": "text/javascript",
    ".svg": "image/svg+xml",
    ".html": "text/html",
    ".mp4": "video/mp4",
    ".woff2": "font/woff2",
}


class Studio(BaseHTTPRequestHandler):
    def log_message(self, *_):
        pass

    def do_POST(self):
        if self.path != token or self.headers.get("Origin") != origin or self.headers.get("Host") != origin[7:]:
            return self.send_error(403)
        events.put(
            (time.perf_counter(), json.loads(self.rfile.read(min(4096, int(self.headers["Content-Length"])))))
        )
        self.send_response(204)
        self.end_headers()

    def do_GET(self):
        path = self.path.split("?")[0]
        if path == token:
            print("Studio demandé", flush=True)
        if path not in assets or self.headers["Host"] != origin[7:]:
            return self.send_error(404)
        data, mime = assets[path]
        interval = self.headers.get("Range") if path == "/film.mp4" else None
        if interval:
            if not re.fullmatch(r"bytes=\d+-\d*", interval):
                return self.send_error(416)
            a, b = interval.removeprefix("bytes=").split("-", 1)
            first, last = int(a), min(int(b or len(data)), len(data) - 1)
            if first > last:
                return self.send_error(416)
            self.send_response(206)
            self.send_header("Content-Range", f"bytes {first}-{last}/{len(data)}")
            data = data[first : last + 1]
        else:
            self.send_response(200)
        self.send_header("Accept-Ranges", "bytes")
        self.send_header("Content-Type", mime)
        self.send_header("Content-Length", str(len(data)))
        self.send_header("Cache-Control", "no-store")
        self.end_headers()
        if self.command != "HEAD":
            # Une recherche vidéo peut interrompre le transfert de la plage précédente.
            with contextlib.suppress(BrokenPipeError, ConnectionResetError, ConnectionAbortedError):
                self.wfile.write(data)

    do_HEAD = do_GET


def prepare(folder):
    film = folder / "film.mp4"
    subprocess.run(
        [
            imageio_ffmpeg.get_ffmpeg_exe(),
            "-loglevel",
            "error",
            "-f",
            "lavfi",
            "-i",
            (
                "testsrc2=s=720x1280:r=30:d=7,drawbox=w=80:h=80:color=blue:t=fill,"
                "drawbox=w=80:h=80:color=red:t=fill:enable='lt(t,2)'"
            ),
            "-f",
            "lavfi",
            "-i",
            "sine=frequency=440:duration=7",
            "-c:v",
            "libx264",
            "-preset",
            "veryfast",
            "-threads",
            "3",
            "-pix_fmt",
            "yuv420p",
            "-c:a",
            "aac",
            "-movflags",
            "+faststart",
            film,
        ],
        check=True,
    )
    files = {
        f"/{p.relative_to(STUDIO).as_posix()}": (p.read_bytes(), types.get(p.suffix, "application/octet-stream"))
        for p in STUDIO.rglob("*")
        if p.is_file()
    }
    scripts = {"stub.js": HERE.parent / "preview/stub.js"}
    if not SHOW:
        scripts["video.js"] = HERE / "video.js"
    html = (STUDIO / "studio.html").read_bytes()
    for name, file in scripts.items():
        files["/" + name] = (file.read_bytes(), types[".js"])
    tags = "".join(f'<script src="/{name}"></script>' for name in scripts)
    files["page"] = (html.replace(b"<script", tags.encode() + b"<script", 1), types[".html"])
    files["/film.mp4"] = (film.read_bytes(), types[".mp4"])
    return files


def commands(folder):
    folder.mkdir()
    (archive,) = (HERE / "artifacts").glob("*.tar.zst")
    with (
        archive.open("rb") as src,
        zstandard.ZstdDecompressor().stream_reader(src) as stream,
        tarfile.open(fileobj=stream, mode="r|") as bundle,
    ):
        bundle.extractall(folder, filter="data")
    candidates = list(folder.rglob("launcher" if MAC else "launcher.exe"))
    if not candidates and not MAC:
        candidates = list(folder.rglob("ClipClapLab.exe"))
    if len(candidates) != 1:
        raise RuntimeError([str(path.relative_to(folder)) for path in folder.rglob("*.exe")])
    native = candidates[0]
    electron = Path(
        subprocess.check_output(["node", "-p", "require('electron')"], cwd=ROOT / "desktop", text=True).strip()
    )
    return {
        "Electrobun": ([native], native.parents[2] if MAC else folder),
        "Electron": ([electron, HERE / "electron.cjs"], electron.parents[2] if MAC else electron.parent),
    }


def size(root):
    files = [p for p in root.rglob("*") if p.is_file() and not p.is_symlink()]
    with tempfile.TemporaryFile() as output:
        with zipfile.ZipFile(output, "w", zipfile.ZIP_DEFLATED, compresslevel=6) as z:
            for p in files:
                z.write(p, p.relative_to(root))
        return {"bytes": sum(p.stat().st_size for p in files), "zip": output.tell()}


def sample(proc, before):
    family = [proc, *proc.children(recursive=True)]
    # WebKit ouvre ses processus via XPC, hors de l’arbre de la fenêtre.
    if MAC and proc.name() == "launcher":
        owner = ctypes.CDLL(None).responsibility_get_pid_responsible_for_pid
        for p in psutil.process_iter(["name"]):
            if p.pid not in before and "WebKit" in (p.info["name"] or "") and owner(p.pid) == owner(proc.pid):
                family.append(p)
    rss = 0
    for p in set(family):
        try:
            rss += p.memory_info().rss
        except psutil.Error:
            pass
    return rss


def run(cmd, profile):
    global token
    assets.pop(token, None)
    token = "/" + secrets.token_hex(18)
    assets[token] = assets["page"]
    env = dict(
        os.environ,
        LAB_URL=origin + token,
        LAB_PROFILE=str(profile),
        WEBVIEW2_USER_DATA_FOLDER=str(profile),
        LAB_SHOW=str(int(SHOW)),
    )
    profile.mkdir()
    before = set(psutil.pids())
    start = time.perf_counter()
    proc = psutil.Popen(cmd, env=env, cwd=cmd[0].parent)
    phase = "loading"
    result = {}
    memory = {"ready": [], "playing": []}
    try:
        if SHOW:
            return proc.wait()
        while time.perf_counter() - start < 45:
            try:
                at, msg = events.get(timeout=0.15)
            except queue.Empty:
                if phase in memory:
                    memory[phase].append(sample(proc, before))
                if proc.poll() is not None:
                    raise RuntimeError(f"Fermeture prématurée {proc.returncode} ({phase})")
                continue
            phase = msg.pop("phase")
            result.update(msg)
            if phase == "ready":
                result["startupMs"] = round((at - start) * 1000)
            if phase in ("done", "error"):
                break
        for key, values in memory.items():
            result[key + "RSS"] = int(statistics.median(values)) if values else 0
        if phase != "done":
            print("Processus", [p.name() for p in proc.children(recursive=True)])
        result["phase"] = phase
        print(json.dumps(result), flush=True)
        return result
    finally:
        if proc.is_running():
            children = proc.children(recursive=True)
            for child in [*reversed(children), proc]:
                try:
                    child.kill()
                except psutil.Error:
                    pass
            proc.wait(timeout=10)
            psutil.wait_procs(children, timeout=5)


if __name__ == "__main__":
    with (
        tempfile.TemporaryDirectory() as temp,
        ThreadingHTTPServer(("127.0.0.1", 0), Studio) as server,
        contextlib.ExitStack() as cleanup,
    ):
        root = Path(temp)
        assets = prepare(root)
        origin = f"http://127.0.0.1:{server.server_port}"
        threading.Thread(target=server.serve_forever, daemon=True).start()
        cleanup.callback(server.shutdown)
        apps = commands(root / "native")
        if SHOW:
            sys.exit(run(apps["Electrobun"][0], root / "manual"))
        results = {name: [] for name in apps}
        for i in range(1 if "--test" in sys.argv else 7):
            for name in list(apps)[:: (-1) ** i]:
                print(name, i, flush=True)
                result = run(apps[name][0], root / (name + str(i)))
                if not (
                    result["phase"] == "done"
                    and result["dimensions"] == [720, 1280]
                    and len(result["seeks"]) == 6
                    and 6.9 < result["audioSeconds"] < 7.1
                    and result["peak"] > 0.05
                    and result["position"] > 4
                    and result["playingRSS"]
                    and result["readyRSS"]
                ):
                    raise RuntimeError(f"Vidéo ou mesure invalide sur {name}")
                if i:
                    results[name].append(result)
        for name, rows in results.items():
            keys = [
                "startupMs",
                "settingsMs",
                "helpMs",
                "frameMs",
                "seekMs",
                "sixMs",
                "audioMs",
                "readyRSS",
                "playingRSS",
            ]
            stats = {k: statistics.median(row[k] for row in rows) for k in keys} if rows else {}
            print("RESULT", name, json.dumps({**stats, **size(apps[name][1])}), flush=True)
