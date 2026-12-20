"""Comparer le lot ACP livré et un exécutable Bun AOT sans toucher à l'application."""

import argparse
import base64
import json
import os
import platform
import shutil
import statistics
import struct
import subprocess
import tarfile
import tempfile
import time
from pathlib import Path
from threading import Timer

HERE = Path(__file__).resolve().parent
ACP = HERE.parent / "acp"
WIN = os.name == "nt"
EXT = ".exe" if WIN else ""
NODE = "node-win-x64" if WIN else "node-bin-darwin-arm64"
ADAPTER = "@agentclientprotocol/codex-acp/dist/index.js"
ORIGIN = "studio://app/"
RUNS = 15


def prepare(root):
    src = root / "sources"
    src.mkdir()
    for path in ACP.glob("*.mjs"):
        if path.name not in ["lecture.mjs", "poc.mjs"]:
            shutil.copy(path, src)
    for name in ["package.json", "bun.lock"]:
        shutil.copy(ACP / name, src)
    subprocess.run(["bun", "install", "--frozen-lockfile", "--ignore-scripts"], cwd=src, check=True)
    modules = src / "node_modules"
    node = modules / NODE / "bin" / ("node" + EXT)
    adapter = modules / ADAPTER
    native = root / "autonome"
    native.mkdir()
    exe = native / ("liaison" + EXT)
    mock = root / ("simulation" + EXT)
    shutil.copy(HERE / "codex.mjs", root)
    subprocess.run(["bun", "compile", "codex.mjs", "--outfile", mock], cwd=root, check=True)

    # Le répertoire virtuel de Bun ne contient ni installation.json ni le cache des médias.
    # Modifier seulement une copie de travail et refuser une évolution inattendue des sources.
    build = src / "compilation"
    build.mkdir()
    shutil.copy(HERE / "entree.mjs", build)
    for path in src.glob("*.mjs"):
        text = path.read_text(encoding="utf8")
        if path.name == "hote.mjs":
            if text.count("import.meta.dirname") != 2:
                raise RuntimeError("Vérifier les chemins de la liaison")
            text = text.replace("import.meta.dirname", "join(process.execPath, '..')")
        if path.name == "agent.mjs":
            for old, new in [
                ("process.versions.bun ? 'node' : process.execPath", "process.execPath"),
                (f"[join(import.meta.dirname, 'node_modules/{ADAPTER}')]", "['--adaptateur']"),
                ("if (process.versions.bun) console.log(agent, init.agentInfo.version, avant);", ""),
            ]:
                if text.count(old) != 1:
                    raise RuntimeError(f"Adapter la copie expérimentale de {path.name}")
                text = text.replace(old, new)
        (build / path.name).write_text(text, encoding="utf8")
    subprocess.run(["bun", "compile", "entree.mjs", "--outfile", exe], cwd=build, check=True)
    return node, adapter, exe, mock


def frame(message):
    data = json.dumps(message).encode()
    return struct.pack("<I", len(data)) + data


def response(stream, adapter):
    if adapter:
        for line in stream:
            message = json.loads(line)
            if message.get("id") == 1:
                return message
        raise EOFError("Aucune réponse ACP")
    (size,) = struct.unpack("<I", stream.read(4))
    if size > 65536:
        raise ValueError("Sortie du protocole polluée")
    msg = json.loads(stream.read(size))
    if "part" in msg:
        return [msg, response(stream, False)]
    return msg


def measure(cmd, env, request, adapter=False):
    start = time.perf_counter_ns()
    proc = subprocess.Popen(cmd, cwd=env["HOME"], env=env, stdin=subprocess.PIPE, stdout=subprocess.PIPE)
    timer = Timer(15, proc.kill)
    timer.start()
    try:
        proc.stdin.write(request)
        proc.stdin.flush()
        result = response(proc.stdout, adapter)
        elapsed = (time.perf_counter_ns() - start) / 1e6
        proc.stdin.close()
        if proc.wait() != 0:
            raise RuntimeError(f"Échec de {cmd[0]}")
        return elapsed, result
    finally:
        timer.cancel()
        if proc.poll() is None:
            proc.kill()
            proc.wait()


def commands(root, node, adapter, exe, mock):
    home = root / "profil"
    home.mkdir()
    env = {k: os.environ[k] for k in ["SystemRoot", "WINDIR", "PATHEXT", "ComSpec"] if k in os.environ}
    for key in ["HOME", "USERPROFILE", "TMP", "TEMP", "TMPDIR", "APPDATA", "LOCALAPPDATA", "CODEX_HOME"]:
        env[key] = str(home)
    env["PATH"] = str(Path(env["SystemRoot"]) / "System32") if WIN else "/usr/bin:/bin"
    env["CODEX_PATH"] = str(mock)
    if shutil.which("node", path=env["PATH"]):
        raise RuntimeError("Node accessible dans le PATH")
    cfg = {"origin": ORIGIN, "path": env["PATH"], "codex": str(mock)}
    for folder in [root / "sources", exe.parent]:
        (folder / "installation.json").write_text(json.dumps(cfg), encoding="utf8")
    return env, {
        "Node": ([node, root / "sources/hote.mjs", ORIGIN], [node, adapter]),
        "AOT": ([exe, ORIGIN], [exe, "--adaptateur"]),
    }


def size(root, label, cmd):
    # Même compression, sans les CLI natifs, modèles et outils vidéo communs.
    base = root / ("sources" if label == "Node" else "autonome")
    files = [cmd[0]]
    if label == "Node":
        files.extend(base.glob("*.mjs"))
        for folder in (base / "node_modules").iterdir():
            if folder.name.startswith(".") or folder.name in [NODE, "@openai", "@xai-official"]:
                continue
            files.extend(f for f in folder.rglob("*") if f.is_file())
    archive = root / (label + ".tar.gz")
    with tarfile.open(archive, "w:gz", compresslevel=6) as tar:
        for path in sorted(files):
            tar.add(path, arcname=path.relative_to(base))
    return {"raw": sum(p.stat().st_size for p in files), "gzip": archive.stat().st_size}


def probe(root, output):
    node, adapter_path, exe, mock = prepare(root)
    env, variants = commands(root, node, adapter_path, exe, mock)
    print(
        "Bun",
        subprocess.check_output(["bun", "--version"], text=True).strip(),
        "Node",
        subprocess.check_output([node, "--version"], text=True).strip(),
        flush=True,
    )
    init = (
        json.dumps(
            {
                "jsonrpc": "2.0",
                "id": 1,
                "method": "initialize",
                "params": {"protocolVersion": 1, "clientCapabilities": {}},
            }
        ).encode()
        + b"\n"
    )
    key = "00000000-0000-0000-0000-000000000000"
    png = "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII="
    cache = root / "recuperation"
    cache.mkdir()
    (cache / (key + ".png")).write_bytes(base64.b64decode(png))
    marker = Path(env["HOME"]) / "initialisations"
    requests = {
        "cache": frame({"agent": "codex", "collect": key}),
        "initialize": init,
        "refusal": frame({"agent": "codex", "check": True}),
    }
    version = json.loads((root / "sources/package.json").read_text())["dependencies"][
        "@agentclientprotocol/codex-acp"
    ]
    timings = {name: {case: [] for case in requests} for name in variants}
    for i in range(RUNS + 1):
        for case, request in requests.items():
            for name in list(variants)[:: 1 if i % 2 else -1]:
                host, adapter = variants[name]
                marker.unlink(missing_ok=True)
                direct = case == "initialize"
                ms, result = measure(adapter if direct else host, env, request, direct)
                methods = marker.read_text().split() if marker.exists() else []
                if direct:
                    reply = result["result"]
                    valid = (
                        "initialize" in methods
                        and reply["protocolVersion"] == 1
                        and reply["agentInfo"]["version"] == version
                        and reply["agentCapabilities"]["promptCapabilities"]["image"]
                    )
                elif case == "cache":
                    valid = result == [{"part": png}, {"done": True, "cut": False}] and not methods
                else:
                    valid = (
                        "initialize" in methods
                        and "account/read" in methods
                        and "turn/start" not in methods
                        and result == {"error": "Échec de la liaison ACP"}
                    )
                if not valid:
                    raise RuntimeError(f"{name} {case} {methods} {result}")
                if i:
                    timings[name][case].append(round(ms, 2))
        print(f"Passage {i}/{RUNS}", flush=True)
    for name, (host, _) in variants.items():
        stats = {case: round(statistics.median(values), 2) for case, values in timings[name].items()}
        print(
            "ACP_RESULT",
            platform.system(),
            platform.machine(),
            name,
            json.dumps(dict(**size(root, name, host), **stats)),
        )
        print("ACP_MS", name, json.dumps(timings[name]))

    if output:
        output.mkdir(parents=True, exist_ok=False)
        shutil.copy2(exe, output)


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--sortie", type=Path, help="Dossier neuf pour conserver le binaire expérimental")
    args = parser.parse_args()
    with tempfile.TemporaryDirectory() as tmp:
        probe(Path(tmp), args.sortie)
