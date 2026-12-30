# Heritage D3j Brewery and Category

The [approved handoff](https://drive.google.com/file/d/19wSmJT7ghny2DRkmk674p2O8mbfOZIn3/view)
and [package manifest](https://drive.google.com/file/d/1RVWqU6j6vEtiQmI4zvc9A0VmPSep3CLb/view)
reuse DC-01, BD-01, BD-02, BD-04, BD-05, AV-08 and AV-10.
No new masters or derivatives are bundled. The generic brewery scene is DC-01.
The original DC-01 and AV-10 Drive checksums match the
[Discover](heritage-discover.md) and [Home](heritage-home.md) records.
The BD-01, BD-02, BD-04 and BD-05 master checksums and bundled derivative
checksums match the [Beer Detail record](heritage-d3f.md).

The catalog returns a limited trending list for categories. Counts describe
the returned rows. Style and ABV labels use matching beer details when the
list omits them. Style filters operate on the loaded rows. No rating or
artwork association is inferred. The shared artwork slot falls back to AV-10
until a verified product or category/style association is available.

Tried indicators use the existing identity-scoped, confirmed activity read.
Unknown activity has no indicator. Beer navigation pushes onto the current
stack so Back returns to the originating screen. Shared links use the
existing canonical brewery route.

Native acceptance requires a compatible owned simulator and Metro session.
The iPhone 18 Pro Max doctor found an incompatible Metro listener and native
build signature. Existing sessions were preserved. Day/Night screenshots
remain pending. Dedicated iPhone 17e and Android acceptance remain deferred.
