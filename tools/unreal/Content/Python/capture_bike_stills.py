"""Render the pair, each bike and tire contact after a successful UE5 import.

Part of Joe Martin's Vice Visor project. Model credits are in MODELS.md.
Use File > Execute Python Script, or see tools/unreal/README.md for unattended runs.
"""
from datetime import datetime
import json
import math
import os
from pathlib import Path
import re
import struct
import zlib

import unreal as ue
from bike_geometry import BIKES


CAMERAS = (("A · Pair", "A - Pair"), ("B · Light Bee X", "B - Light Bee X"),
           ("C · Ultra Bee", "C - Ultra Bee"), ("D · Ground contact", "D - Ground contact"))
SUBJECTS = tuple(label for _, _, label, _ in BIKES) + ("Slate floor", "Backdrop")
ACTORS = SUBJECTS + tuple(name for name, _ in CAMERAS)
RENDER = ue.RenderingLibrary


def require(condition, reason):
    if not condition:
        raise RuntimeError(reason)


def load_take():
    root = Path(ue.Paths.convert_relative_path_to_full(ue.Paths.project_dir()))
    private = root / "Private"
    require((root / "ViceBikeStudio.uproject").is_file() and (private / "models.json").is_file(),
            "Open the private ViceBikeStudio project")
    reports = [p for p in private.glob("Take_*.json") if re.fullmatch(r"Take_[0-9]{3,4}", p.stem)
               and (root / "Content" / "BeeStudio" / p.stem / "TwinFloor.umap").is_file()]
    require(reports, "Import the bikes successfully before running capture_bike_stills.py")
    report = max(reports, key=lambda p: int(p.stem[5:]))
    data = json.loads(report.read_text(encoding="utf-8"))
    level = f"/Game/BeeStudio/{report.stem}/TwinFloor"
    require(data["level"] == level and all(data["bikes"][slug]["usable_material_slots"] > 0
                                           for _, slug, _, _ in BIKES), f"Unexpected report {report}")
    levels = ue.get_editor_subsystem(ue.LevelEditorSubsystem)
    require(not levels.is_in_play_in_editor(), "Stop Play In Editor before capturing")
    editor = ue.get_editor_subsystem(ue.UnrealEditorSubsystem)
    world = editor.get_editor_world()
    if not world or world.get_path_name().split(".")[0] != level:
        require(not ue.EditorLoadingAndSavingUtils.get_dirty_map_packages(),
                "Save changes before switching review maps")
        require(levels.load_level(level), f"Could not load {level}")
        world = editor.get_editor_world()
    require(world and world.get_path_name().split(".")[0] == level, "Unexpected editor world")
    actors = ue.get_editor_subsystem(ue.EditorActorSubsystem)
    stage = {}
    for actor in actors.get_all_level_actors():
        name = actor.get_actor_label()
        if name in ACTORS:
            require(name not in stage, f"Duplicate actor {name}")
            stage[name] = actor
    for name in ACTORS:
        require(name in stage, f"Missing {name} in {level}")
    for _, slug, label, _ in BIKES:
        part = stage[label].get_component_by_class(ue.StaticMeshComponent)
        mesh = part and part.get_editor_property("static_mesh")
        require(mesh and mesh.get_path_name() == data["bikes"][slug]["mesh"],
                f"The mesh for {label} differs from the completed import")
    folder = private / "Stills" / f"{report.stem}-{datetime.now():%Y%m%d-%H%M%S-%f}"
    return world, actors, stage, folder, level


def target(world, width, height):
    rt = RENDER.create_render_target2d(world, width, height, ue.TextureRenderTargetFormat.RTF_RGBA8)
    require(rt, "No render target. Use full editor mode with an active rendering RHI.")
    rt.set_editor_property("target_gamma", 2.2)
    return rt


def expose(capture, bias):
    post = ue.PostProcessSettings()
    for key, value in (
        ("auto_exposure_method", ue.AutoExposureMethod.AEM_MANUAL),
        ("auto_exposure_apply_physical_camera_exposure", False),
        ("auto_exposure_bias", bias),
        ("motion_blur_amount", 0.0),
        ("vignette_intensity", .19),
    ):
        post.set_editor_property(key, value)
        post.set_editor_property("override_" + key, True)
    capture.set_editor_property("post_process_settings", post)
    capture.set_editor_property("post_process_blend_weight", 1.)


def meter(world, capture, shared_bias):
    """Only read back a 160 x 90 pilot. Never move a full-size frame through Python."""
    pilot = target(world, 160, 90)
    capture.set_editor_property("texture_target", pilot)
    bias = -5.0 if shared_bias is None else shared_bias
    for attempt in range(5):
        expose(capture, bias)
        capture.capture_scene()
        colors = RENDER.read_render_target(world, pilot)
        require(colors is not None and len(colors) == 160 * 90, "Pilot readback failed")
        sample = [colors[i] for i in range(0, len(colors), 7)]
        luma = sorted(.2126*c.r + .7152*c.g + .0722*c.b for c in sample)
        dark, mid, bright = (round(luma[int(q * len(luma))], 1) for q in (.03, .5, .995))
        ue.log(f"Vice Bike Studio pilot EV bias {bias:+.2f}, display levels {dark}/{mid}/{bright}")
        if shared_bias is not None or (72 <= mid <= 125 and 156 <= bright <= 250) or attempt == 4:
            break
        # A middle gray in the slate and a soft highlight on the white fairing.
        error = .66 * math.log2(96/max(mid, 2.)) + .34 * math.log2(228/max(bright, 2.))
        bias = max(-13., min(5., bias + max(-3., min(3., 2.1*error))))
    require(bright > 35 and bright - dark > 25 and mid < 234,
            "Blank or clipped pilot. Check RHI, shader completion and lighting.")
    return bias, [dark, mid, bright]


def png_end(data, width, height):
    """Return the end of a complete PNG, including its final CRC."""
    require(data[:8] == b"\x89PNG\r\n\x1a\n", "Expected a PNG from the editor")
    offset = 8
    has_image = False
    while offset + 12 <= len(data):
        size, kind = struct.unpack_from(">I4s", data, offset)
        end = offset + 12 + size
        require(end <= len(data), "Truncated PNG chunk")
        crc = zlib.crc32(memoryview(data)[offset+4:end-4])
        require(crc == struct.unpack_from(">I", data, end-4)[0], "PNG checksum mismatch")
        if offset == 8:
            require(kind == b"IHDR" and size == 13 and
                    struct.unpack_from(">II", data, offset+8) == (width, height),
                    "The editor changed the frame size")
        elif kind == b"IHDR":
            raise RuntimeError("Duplicate PNG header")
        if kind == b"IEND":
            require(has_image and size == 0, "Missing image or malformed PNG footer")
            return end
        has_image |= kind == b"IDAT" and size > 0
        offset = end
    raise RuntimeError("Missing PNG footer")


def write_frame(world, rt, folder, title, width, height):
    # Direct render-target export is synchronous. A JPEG companion also
    # works with decoders that interpret a spare render-target alpha as zero.
    png = folder / (title + ".png")
    # Some editor builds serialize a larger buffer than the encoded PNG.
    # Retain only the verified chunks. Never expose trailing buffer data.
    raw = folder / (title + ".staging.png")
    try:
        RENDER.export_render_target(world, rt, str(folder), raw.name)
        require(raw.is_file() and raw.stat().st_size > 8192, f"Empty export {png}")
        data = raw.read_bytes()
        end = png_end(data, width, height)
        with png.open("xb") as destination:
            destination.write(memoryview(data)[:end])
    finally:
        raw.unlink(missing_ok=True)
    files = [png.name]
    if data[25] in (4, 6) and hasattr(ue, "ImageWriteBlueprintLibrary"):
        try:
            jpg = png.with_suffix(".jpg")
            options = ue.ImageWriteOptions(format=ue.DesiredImageFormat.JPG, compression_quality=100,
                                           overwrite_file=False, async_=False)
            ue.ImageWriteBlueprintLibrary.export_to_disk(rt, str(jpg), options)
            if jpg.is_file() and jpg.stat().st_size > 8192:
                files.append(jpg.name)
        except Exception as error:
            ue.log_warning(f"Could not write optional JPEG companion: {error}")
    return files


def main():
    # Editing target gamma above 2048 px triggers a confirmation dialog.
    # In an unattended editor this can crop the target to a different aspect.
    width = int(os.getenv("VV_UE_WIDTH", "2048"))
    require(960 <= width <= 2048 and width % 16 == 0, "Width must be 960–2048 and divisible by 16")
    height = width * 9 // 16
    bias = None
    if "VV_UE_BIAS" in os.environ:
        bias = float(os.environ["VV_UE_BIAS"])
        require(-13 <= bias <= 5, "Invalid manual exposure")
    world, actors, stage, folder, level = load_take()
    info = {"level": level, "size": [width, height], "frames": []}
    folder.mkdir(parents=True, exist_ok=False)
    selection = list(actors.get_selected_level_actors())
    ue.AutomationLibrary.finish_loading_before_screenshot()
    for label, title in CAMERAS:
        camera = stage[label].get_component_by_class(ue.CameraComponent)
        loc, rot = camera.get_world_location(), camera.get_world_rotation()
        fov = camera.get_editor_property("field_of_view")
        rig = actors.spawn_actor_from_class(ue.SceneCapture2D, loc, rot, transient=True)
        require(rig, "Could not spawn a transient scene capture")
        try:
            cap = rig.get_component_by_class(ue.SceneCaptureComponent2D)
            # A one-shot capture needs a view state for its exposure settings.
            cap.set_editor_property("always_persist_rendering_state", True)
            cap.set_editor_property("capture_every_frame", False)
            cap.set_editor_property("capture_on_movement", False)
            cap.set_editor_property("capture_source", ue.SceneCaptureSource.SCS_FINAL_COLOR_LDR)
            cap.set_editor_property("fov_angle", fov)
            cap.set_editor_property("primitive_render_mode",
                                    ue.SceneCapturePrimitiveRenderMode.PRM_USE_SHOW_ONLY_LIST)
            # Use the component API. UE 5.9 restricts writes to ShowOnlyActors
            # on an editor-created capture.
            for name in SUBJECTS:
                if label.startswith(("B · ", "C · ")) and name in SUBJECTS[:2] and name != label[4:]:
                    continue
                cap.show_only_actor_components(stage[name])
            bias, levels = meter(world, cap, bias)
            image = target(world, width, height)
            cap.set_editor_property("texture_target", image)
            ue.AutomationLibrary.finish_loading_before_screenshot()
            cap.capture_scene()
            files = write_frame(world, image, folder, title, width, height)
            info["frames"].append({"camera": label, "fov": fov, "exposure_bias": bias,
                                   "pilot_luma": levels, "files": files})
            ue.log(f"Vice Bike Studio captured {folder / files[0]}")
        finally:
            actors.destroy_actor(rig)
            actors.set_selected_level_actors(selection)
    (folder / "capture.json").write_text(json.dumps(info, indent=2, ensure_ascii=False), encoding="utf-8")
    ue.log(f"Vice Bike Studio stills complete: {folder}")


if __name__ == "__main__":
    main()
