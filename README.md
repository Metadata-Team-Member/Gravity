# Gravity

**Gravity is the geometric curvature imposed on spacetime in relation to the matter and energy in which it resides.**

Interactive 3D simulation of spacetime curvature. Increase the mass/energy of a sphere and watch the grid (spacetime) deform into a deeper well. Push it far enough and the properties change — a black hole forms.

## Live Demo

Once the repository is public and GitHub Pages is enabled:

**https://metadata-team-member.github.io/Gravity/**

## Controls

- **Add Sphere** — place a mass at the origin
- **+ Mass / − Mass** — increase or decrease mass/energy
- Watch the gridlines curve deeper; at high mass the sphere becomes a black hole

## How it works

Built with plain HTML, CSS, and JavaScript + Three.js (CDN).  
The grid vertices are displaced according to a simple Gaussian-like potential that approximates a gravitational well. Higher mass deepens and widens the curvature. Beyond a threshold the visual properties switch to represent a black hole (event horizon).

## Iterate

This is a starting visual model. Ideas for next steps:
- More accurate Schwarzschild metric visualization
- Multiple masses and their interaction
- Light-ray tracing / gravitational lensing
- Proper event horizon + photon sphere
- Time dilation indicators

Feel free to fork and improve.
