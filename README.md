# Gravity

Exact equatorial embedding of a Schwarzschild constant-time slice, plus the Hawking flux at the horizon.

**Live:** https://metadata-team-member.github.io/Gravity/

## Controls

- Scroll — Schwarzschild radius \(r_s = 2GM/c^2\) (geometric units \(G = c = 1\), so \(M = r_s/2\))
- Ctrl+scroll or Cmd+scroll — zoom. Close to the throat, the Hawking quanta are visible
- Drag — orbit the camera

## What is exact

- Spatial geometry is Flamm’s paraboloid \(z(r) = 2\sqrt{r_s(r-r_s)}\) outside a horizon, and the constant-density stellar interior matched to it when \(r_s\) is below the stellar radius.
- Clock color and hand speed use the lapse: \(\sqrt{1-r_s/r}\) outside, and the interior redshift \((3/2)\sqrt{1-r_s/R} - (1/2)\sqrt{1 - r_s r^2/R^3}\).
- Light rays are integrated from \(d^2u/d\phi^2 + u = (3/2) r_s u^2\). The panel compares one ray with the weak-field deflection \(4GM/c^2b\).
- Photon sphere at \(1.5 r_s\), innermost stable circular orbit at \(3 r_s\).
- A horizon exists only once \(r_s\) reaches the star. Above the Buchdahl limit \(r_s = (8/9) R\) a static constant-density star cannot exist.

## What is a depiction

Hawking quanta are drawn where the outgoing modes originate, just outside the horizon. Outgoing sparks climb and redshift; their partners fall toward the throat and freeze in Schwarzschild time. Spawn rate follows \(T_H = \hbar c^3 / (8\pi G M k_B) \propto 1/M\). The pairs are a picture of that flux, not a literal animation of the Bogoliubov calculation. Back-reaction is not included.

This is one slice. Other slices (Painlevé–Gullstrand) have flat space and the same spacetime. Spin (Kerr) is not in this view.
