"""Finishes the README pictures that build.mjs rendered: trims page screenshots to their content
and joins the demo frames into GIFs. Needs Pillow (pip install pillow)."""

import json
import sys

from PIL import Image, ImageChops

MARGIN = 48  # pixels kept below the content, at 2x


def trim(path: str) -> None:
    image = Image.open(path).convert("RGB")
    ground = Image.new("RGB", image.size, image.getpixel((image.width - 1, image.height - 1)))
    box = ImageChops.difference(image, ground).getbbox()
    if box:
        bottom = min(image.height, box[3] + MARGIN)
        image.crop((0, 0, image.width, bottom)).save(path, optimize=True)


def gif(out: str, frames: list[dict]) -> None:
    # Each frame gets its own palette: a shared one, drawn from a few frames, lost the colours
    # only some scenes have (the green of "shared" turned teal).
    frames_p = [
        Image.open(frame["file"])
        .convert("RGB")
        .quantize(colors=256, method=Image.Quantize.MEDIANCUT, dither=Image.Dither.NONE)
        for frame in frames
    ]
    frames_p[0].save(
        out,
        save_all=True,
        append_images=frames_p[1:],
        duration=[frame["ms"] for frame in frames],
        loop=0,
        optimize=True,
        disposal=1,
    )


def main() -> None:
    with open(sys.argv[1], encoding="utf-8") as file:
        jobs = json.load(file)
    for job in jobs:
        if job.get("trim"):
            trim(job["file"])
        elif "gif" in job:
            gif(job["gif"], job["frames"])
            print(f"Wrote {job['gif']}")


if __name__ == "__main__":
    main()
