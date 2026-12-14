#!/usr/bin/env python3
"""Initialize and validate a short-drama production ledger.

This tool checks structure, episode coverage, file presence and asset references.
It does not judge story quality or overwrite an existing project.
"""

from __future__ import annotations

import argparse
import json
import re
import sys
from pathlib import Path
from typing import Any


SCHEMA_VERSION = 1
STATUS_VALUES = {"planned", "draft", "approved"}
ASSET_GROUPS = ("characters", "scenes", "props")
EPISODE_DIRS = {
    "script": "03_scripts",
    "storyboard": "06_storyboards",
    "video_prompt": "07_video_prompts",
}
BASE_FILES = {
    "00_source_map.md": "# 原文地图\n\n",
    "01_story_analysis.md": "# 原文分析\n\n",
    "02_episode_outline.md": "# 分集大纲\n\n",
    "04_assets/characters.md": "# 人物资产\n\n",
    "04_assets/scenes.md": "# 场景资产\n\n",
    "04_assets/props.md": "# 道具资产\n\n",
    "04_assets/asset_matrix.md": "# 资产矩阵\n\n",
    "05_image_prompts.md": "# 资产生图提示词\n\n",
}


def _episode_id(number: int) -> str:
    return f"EP{number:03d}"


def _write_json(path: Path, payload: dict[str, Any]) -> None:
    path.write_text(
        json.dumps(payload, ensure_ascii=False, indent=2) + "\n",
        encoding="utf-8",
        newline="\n",
    )


def _new_manifest(title: str, episodes: int, language: str, aspect_ratio: str) -> dict[str, Any]:
    rows = []
    for number in range(1, episodes + 1):
        eid = _episode_id(number)
        rows.append(
            {
                "number": number,
                "id": eid,
                "title": "",
                "source": {"chapters": [], "notes": ""},
                "script": f"{EPISODE_DIRS['script']}/{eid}.md",
                "storyboard": f"{EPISODE_DIRS['storyboard']}/{eid}.md",
                "video_prompt": f"{EPISODE_DIRS['video_prompt']}/{eid}.md",
                "assets": {"characters": [], "scenes": [], "props": []},
                "status": "planned",
            }
        )
    return {
        "schema_version": SCHEMA_VERSION,
        "title": title,
        "source": {"title": "", "chapters_total": 0, "notes": ""},
        "episode_count": episodes,
        "style": {"look": "", "aspect_ratio": aspect_ratio, "language": language},
        "episodes": rows,
        "assets": {group: [] for group in ASSET_GROUPS},
    }


def command_init(args: argparse.Namespace) -> int:
    project = Path(args.project_dir).expanduser().resolve()
    if project.exists() and any(project.iterdir()):
        print(f"ERROR: target is not empty: {project}", file=sys.stderr)
        return 2
    if args.episodes < 1:
        print("ERROR: --episodes must be at least 1", file=sys.stderr)
        return 2
    if not args.title.strip():
        print("ERROR: --title must not be empty", file=sys.stderr)
        return 2

    project.mkdir(parents=True, exist_ok=True)
    for dirname in EPISODE_DIRS.values():
        (project / dirname).mkdir(parents=True, exist_ok=True)
    (project / "04_assets").mkdir(parents=True, exist_ok=True)
    for relative, content in BASE_FILES.items():
        path = project / relative
        path.parent.mkdir(parents=True, exist_ok=True)
        if not path.exists():
            path.write_text(content, encoding="utf-8", newline="\n")

    manifest = _new_manifest(args.title.strip(), args.episodes, args.language, args.aspect_ratio)
    _write_json(project / "production_manifest.json", manifest)
    print(f"Initialized: {project}")
    print(f"Episodes: {args.episodes}")
    print("Next: fill the outline, scripts, asset bible and image prompts, then run validate --strict.")
    return 0


def _load_manifest(project: Path) -> dict[str, Any]:
    manifest_path = project / "production_manifest.json"
    if not manifest_path.is_file():
        raise ValueError(f"missing {manifest_path.name}")
    try:
        data = json.loads(manifest_path.read_text(encoding="utf-8"))
    except json.JSONDecodeError as exc:
        raise ValueError(f"invalid JSON in {manifest_path.name}: {exc}") from exc
    if not isinstance(data, dict):
        raise ValueError("manifest root must be a JSON object")
    return data


def _inside_project(project: Path, relative: str, label: str, errors: list[str]) -> Path | None:
    if not isinstance(relative, str) or not relative.strip():
        errors.append(f"{label}: path is empty or not a string")
        return None
    candidate = (project / relative).resolve()
    try:
        candidate.relative_to(project)
    except ValueError:
        errors.append(f"{label}: path escapes project directory: {relative}")
        return None
    return candidate


def _validate_asset_group(
    project: Path,
    group: str,
    rows: Any,
    strict: bool,
    errors: list[str],
    warnings: list[str],
) -> set[str]:
    ids: set[str] = set()
    if not isinstance(rows, list):
        errors.append(f"assets.{group}: must be a list")
        return ids
    for index, row in enumerate(rows):
        label = f"assets.{group}[{index}]"
        if not isinstance(row, dict):
            errors.append(f"{label}: must be an object")
            continue
        asset_id = row.get("id")
        if not isinstance(asset_id, str) or not asset_id.strip():
            errors.append(f"{label}.id: must be a non-empty string")
            continue
        asset_id = asset_id.strip()
        if asset_id in ids:
            errors.append(f"{label}.id: duplicate asset id {asset_id}")
        ids.add(asset_id)
        if not isinstance(row.get("name"), str):
            errors.append(f"{label}.name: must be a string")
        file_path = _inside_project(project, row.get("file", ""), f"{label}.file", errors)
        if file_path is not None and not file_path.is_file():
            message = f"{label}.file: file not found: {row.get('file')}"
            (errors if strict else warnings).append(message)
        prompt = row.get("prompt")
        if prompt is not None:
            prompt_path = _inside_project(project, prompt, f"{label}.prompt", errors)
            if prompt_path is not None and not prompt_path.is_file():
                message = f"{label}.prompt: file not found: {prompt}"
                (errors if strict else warnings).append(message)
    return ids


def command_validate(args: argparse.Namespace) -> int:
    project = Path(args.project_dir).expanduser().resolve()
    errors: list[str] = []
    warnings: list[str] = []
    if not project.is_dir():
        print(f"ERROR: project directory not found: {project}", file=sys.stderr)
        return 2
    try:
        data = _load_manifest(project)
    except ValueError as exc:
        print(f"ERROR: {exc}", file=sys.stderr)
        return 2

    if data.get("schema_version") != SCHEMA_VERSION:
        errors.append(f"schema_version must be {SCHEMA_VERSION}")
    if not isinstance(data.get("title"), str) or not data["title"].strip():
        errors.append("title must be a non-empty string")

    all_asset_ids: dict[str, str] = {}
    assets = data.get("assets")
    if not isinstance(assets, dict):
        errors.append("assets must be an object")
        assets = {}
    for group in ASSET_GROUPS:
        ids = _validate_asset_group(project, group, assets.get(group, []), args.strict, errors, warnings)
        for asset_id in ids:
            if asset_id in all_asset_ids:
                errors.append(
                    f"asset id {asset_id} is duplicated across {all_asset_ids[asset_id]} and {group}"
                )
            else:
                all_asset_ids[asset_id] = group

    episodes = data.get("episodes")
    if not isinstance(episodes, list):
        errors.append("episodes must be a list")
        episodes = []
    episode_count = data.get("episode_count")
    if not isinstance(episode_count, int) or episode_count < 1:
        errors.append("episode_count must be a positive integer")
    elif episode_count != len(episodes):
        errors.append(f"episode_count {episode_count} does not match {len(episodes)} episode rows")

    seen_numbers: set[int] = set()
    seen_episode_ids: set[str] = set()
    expected_numbers = list(range(1, len(episodes) + 1))
    actual_numbers: list[int] = []
    for index, episode in enumerate(episodes):
        label = f"episodes[{index}]"
        if not isinstance(episode, dict):
            errors.append(f"{label}: must be an object")
            continue
        number = episode.get("number")
        if not isinstance(number, int):
            errors.append(f"{label}.number: must be an integer")
        else:
            actual_numbers.append(number)
            if number in seen_numbers:
                errors.append(f"{label}.number: duplicate episode number {number}")
            seen_numbers.add(number)
        eid = episode.get("id")
        if not isinstance(eid, str) or not re.fullmatch(r"EP\d{3,}", eid):
            errors.append(f"{label}.id: must match EP followed by at least three digits")
        elif eid in seen_episode_ids:
            errors.append(f"{label}.id: duplicate episode id {eid}")
        else:
            seen_episode_ids.add(eid)
        if not isinstance(episode.get("title"), str):
            errors.append(f"{label}.title: must be a string")
        status = episode.get("status")
        if status not in STATUS_VALUES:
            errors.append(f"{label}.status: must be one of {sorted(STATUS_VALUES)}")
        source = episode.get("source")
        if not isinstance(source, dict):
            errors.append(f"{label}.source: must be an object")
        else:
            chapters = source.get("chapters")
            if not isinstance(chapters, list) or any(not isinstance(x, int) or x < 1 for x in chapters):
                errors.append(f"{label}.source.chapters: must be a list of positive integers")

        refs = episode.get("assets")
        if not isinstance(refs, dict):
            errors.append(f"{label}.assets: must be an object")
        else:
            for group in ASSET_GROUPS:
                values = refs.get(group, [])
                if not isinstance(values, list) or any(not isinstance(x, str) for x in values):
                    errors.append(f"{label}.assets.{group}: must be a list of strings")
                    continue
                for asset_id in values:
                    if asset_id not in all_asset_ids:
                        errors.append(f"{label}.assets.{group}: unknown asset id {asset_id}")
                    elif all_asset_ids[asset_id] != group:
                        errors.append(
                            f"{label}.assets.{group}: {asset_id} is registered as {all_asset_ids[asset_id]}"
                        )

        for key in ("script", "storyboard", "video_prompt"):
            path_value = episode.get(key)
            path = _inside_project(project, path_value, f"{label}.{key}", errors)
            if path is None:
                continue
            if not path.is_file():
                message = f"{label}.{key}: file not found: {path_value}"
                (errors if args.strict else warnings).append(message)
            elif args.strict and path.stat().st_size == 0:
                errors.append(f"{label}.{key}: file is empty: {path_value}")

    if actual_numbers and actual_numbers != expected_numbers:
        errors.append(
            "episode numbers must be continuous from 1: "
            f"expected {expected_numbers[:3]}... got {actual_numbers[:3]}..."
        )

    source = data.get("source")
    if not isinstance(source, dict):
        errors.append("source must be an object")
    else:
        chapters_total = source.get("chapters_total")
        if not isinstance(chapters_total, int) or chapters_total < 0:
            errors.append("source.chapters_total must be a non-negative integer")
        elif chapters_total > 0:
            for index, episode in enumerate(episodes):
                if not isinstance(episode, dict):
                    continue
                chapters = episode.get("source", {}).get("chapters", [])
                if isinstance(chapters, list):
                    for chapter in chapters:
                        if isinstance(chapter, int) and chapter > chapters_total:
                            errors.append(
                                f"episodes[{index}].source.chapters contains {chapter}, "
                                f"but source.chapters_total is {chapters_total}"
                            )

    if not all_asset_ids:
        warnings.append("no assets are registered yet")

    print(f"Project: {project}")
    print(f"Episodes: {len(episodes)}")
    print(f"Assets: {len(all_asset_ids)}")
    print(f"Errors: {len(errors)}")
    print(f"Warnings: {len(warnings)}")
    for item in errors:
        print(f"ERROR: {item}")
    for item in warnings:
        print(f"WARNING: {item}")
    if errors:
        return 2
    print("Validation passed" + (" (strict)" if args.strict else ""))
    return 0


def build_parser() -> argparse.ArgumentParser:
    parser = argparse.ArgumentParser(description=__doc__)
    sub = parser.add_subparsers(dest="command", required=True)

    init = sub.add_parser("init", help="Create a new project and production ledger")
    init.add_argument("project_dir")
    init.add_argument("--title", required=True)
    init.add_argument("--episodes", required=True, type=int)
    init.add_argument("--language", default="zh-CN")
    init.add_argument("--aspect-ratio", default="16:9")
    init.set_defaults(func=command_init)

    validate = sub.add_parser("validate", help="Validate ledger structure and references")
    validate.add_argument("project_dir")
    validate.add_argument("--strict", action="store_true", help="Require episode delivery files to exist")
    validate.set_defaults(func=command_validate)
    return parser


def main() -> int:
    parser = build_parser()
    args = parser.parse_args()
    return args.func(args)


if __name__ == "__main__":
    raise SystemExit(main())
