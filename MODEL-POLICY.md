# Public bike assets

Players can [install Vice Visor](https://gtavicevisor.com/#download) and select a bike in **F10 → Spawn → E-Moto**. The game uses converted ride packs. Installing the separate Garage presets is optional.

## What belongs in a public update

- Publish rendered images, turntable frames and clips. Keep attribution for every source.
- Keep editable models, production mesh generators, exported geometry, embedded model viewers with samples, and model archives outside public repositories, static hosting and downloadable ZIPs. This includes demos and hidden links.
- Use a local file picker and a synthetic test fixture for geometry tools. Make no network request with the selected file.
- The existing game package contains converted runtime data. These files can be extracted. Converting the bikes to another format does not provide access control. Removing a current download cannot revoke previous files or Git history.

## Check a contribution

Run `python -B tools/test_public_models.py` to try the checks against synthetic examples. These checks detect common mistakes, including some renamed archives, encoded links and model generators. They cannot recognize every representation of a mesh.

Keep private inputs outside the checkout. Run `python tools/check_public_models.py` after staging changes. To opt into the local pre-commit check in a clone that has no custom hooks, run `git config --local core.hooksPath .githooks`. The check reads the staged contents. CI repeats it on both public branches and pull requests. CI reports violations after a push, so check before pushing. Review preview URLs and the final installer inventory as well.
