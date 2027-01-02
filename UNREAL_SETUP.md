# Diamond Legends Unreal prototype

This folder contains the source shell for an original console-style baseball at-bat
prototype. It is not a build of MLB The Show 26 and uses no proprietary models,
HUD, branding, menus, or presentation assets.

## Open and build

1. Install a supported Unreal Engine release through Epic Games Launcher.
2. Open `DiamondLive.uproject` with Unreal Editor.
3. If prompted to regenerate project files, accept.
4. Open `DiamondLiveEditor.Target.cs` project targets in your IDE, or let Unreal
   generate a Visual Studio/Rider solution.
5. Build `DiamondLiveEditor`, then open the project and press Play.

The environment that created this repository did not include Unreal Editor or
Epic's Unreal toolchain, so the C++ sources and executable could not be compiled
or run here.

## Current prototype systems

- Third-person pawn with a plate-facing camera component
- Procedural Engine cube/sphere stadium pieces
- Pitch motion and pitch-target resolution
- Swing timing and PCI target distance checks
- Ball/strike zone debug-call feedback
- Original input bindings for swing and PCI movement

## Reference composition

The current pawn places an oversized placeholder batter on the third-base
camera side, with a low batter-side camera aimed toward the mound and
grandstand. Procedural field, mound, grandstand, lower wall, catcher, and bat
blocks establish the supplied image's broad composition: close foreground
player, dark stands, distant field, and a low plate/mound horizon.

This is an original approximation built from Engine primitives, not a copy of
the reference's models, textures, camera, HUD, or proprietary presentation.

## Next production work

The shell needs an original content pass and validation on a machine with Unreal:

- replace placeholder cubes with original stadium geometry and materials
- add animated pitcher/batter/catcher rigs or animation-ready characters
- add pitch flight, catch, swing, hit-ball, and fielding state machines
- build a plate HUD and broadcast overlays
- add batting count, outs, innings, base runners, and at-bat sequencing
- profile for console-quality rendering and add professional original art/audio
