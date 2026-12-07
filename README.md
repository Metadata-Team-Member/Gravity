# Gravity

Two exact slices of the same Schwarzschild spacetime, plus the equatorial geodesics.

**Live:** https://metadata-team-member.github.io/Gravity/

## Controls

- Scroll — Schwarzschild radius \(r_s = 2GM/c^2\) (geometric units \(G = c = 1\), so \(M = r_s/2\))
- Ctrl+scroll or Cmd+scroll — zoom
- Drag — orbit the camera
- Button — switch slice

## The two slices

**Curved slice.** Schwarzschild \(t = \mathrm{const}\). The surface is Flamm’s isometric embedding of the equatorial geometry, \(z(r) = 2\sqrt{r_s(r - r_s)}\), matched to a constant-density stellar interior when there is no horizon. The height is not a direction in space. A radial fall from rest freezes at the horizon in this time coordinate.

**Rain frame.** Painlevé–Gullstrand. Every spatial slice is exactly Euclidean. The same fall has coordinate speed \(v = -\sqrt{r_s/r}\) and crosses the horizon. The horizon is where that speed reaches light. The singularity is at \(r = 0\), not on the horizon. Grid color is \(v/c\).

## What is integrated

- Null geodesics from \(d^2u/d\phi^2 + u = (3/2) r_s u^2\). One ray is compared with \(4GM/(c^2 b)\).
- A bound timelike orbit. Periapsis and apoapsis fix \(E\) and \(L\). The panel gives the integrated perihelion advance and the weak-field value \(6\pi GM/(c^2 a(1-e^2))\). Close to the hole the weak-field number is not the geodesic.
- Photon sphere \(1.5 r_s\), innermost stable circular orbit \(3 r_s\).
- Hawking quanta just outside the horizon, rate \(\propto 1/M\). In the rain frame the ingoing partner crosses. This is a picture of the flux, not a Bogoliubov calculation, and it does not curve the grid.

Clocks use the static lapse. There are no static observers inside the horizon.

## Spin and the real temperature

- Spin \(a/M\) from 0 to 0.998. The rain-frame grid stays flat. The Doran river falls inward with no swirl, \(\beta=\sqrt{2Mr}/\sqrt{r^2+a^2}\), and equals light on the horizon. The horizon is oblate. The orange wire is the ergosphere. Blue arrows are zero-angular-momentum frames at \(\Omega=-g_{t\phi}/g_{\phi\phi}\), not the river.
- The panel shadow is Bardeen's critical curve for an edge-on observer, in units of \(M\). The faint circle is the Schwarzschild shadow \(3\sqrt{3}\,M\).
- The funnel is exact only at zero spin. The cyan orbit and the yellow rays are Schwarzschild, so they are hidden once the hole spins.
- Physical mass sets only \(T_H\) and the lifetime. \(T_H\) uses the Kerr surface gravity. The printed lifetime is the horizon-area blackbody value \(5120\pi G^2 M^3/(\hbar c^4)\), which ignores spin and greybodies. For a cold hole, Page's photon and graviton rates shorten that by about two. The sparks are not that emission rate, and the diagram size is not that mass.

