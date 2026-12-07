# Gravity

**Gravity is the geometric curvature of spacetime in relation to matter and energy.**

Interactive 3D view of a Schwarzschild spatial slice. Scroll the mass up and the grid stops being Euclidean: lines bend and pack onto a throat. Past the black-hole threshold the throat is the event horizon.

## Live Demo

**https://metadata-team-member.github.io/Gravity/**

## Controls

- **Add Sphere** — place a mass at the origin
- **Scroll** — increase or decrease mass (and the Schwarzschild radius)
- **Ctrl+scroll** (Cmd+scroll on Mac) — zoom the camera

## What the lines are doing

The grid is a constant-time slice around a spherical mass. Curvature of that slice is negligible far away and strong near r ~ r_s (Riemann ~ M/r^3). On the Flamm embedding the surface becomes vertical at the horizon, so a lot of radial distance sits in a small circumference: the lines crowd onto the throat. The drawable radius follows that strong-field region. It is a picture of the spatial geometry, not of the flow of time.

## Iterate

- Null geodesics / gravitational lensing
- A second mass
- The interior vacuum is clipped at the horizon; a stellar interior metric is not modeled
