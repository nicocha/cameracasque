# TEMP-TOUR: makes the app follow the screen chosen on the fake camera (media/democam.mjs), for screenshots. NEVER COMMIT the result.
# Every connected device follows:  curl '127.0.0.1:8099/tour?go=2'   1 camera, 2 gallery, 3 viewer, 4 settings, 5 help
# Apply:  python3 tour.py      Revert: git checkout app/src/app/_layout.tsx "app/src/app/(tabs)/index.tsx"
import os
R = os.path.join(os.path.dirname(os.path.abspath(__file__)), '../../../src/app/')


def patch(name, *edits):
    s = open(R + name).read()
    for a, b in edits:
        assert s.count(a) == 1, (name, a)
        s = s.replace(a, b)
    open(R + name, 'w').write(s)


patch('_layout.tsx',
      ("import { DarkTheme, DefaultTheme, ThemeProvider } from 'expo-router';",
       "import { DarkTheme, DefaultTheme, ThemeProvider, router } from 'expo-router';\n"
       "import { useEffect as useTourEffect } from 'react';\n"
       "import { BASE, cam } from '../camera';\n"
       "import { browsing } from '../media';"),
      ("export default function Layout() {\n", """export default function Layout() {
  // TEMP-TOUR
  useTourEffect(() => {
    let at = '1';
    const id = setInterval(async () => {
      const step = await fetch(`${BASE}/tour`).then((r) => r.text(), () => at);
      if (step === at) return;
      const from = at;
      at = step;
      if (from === '3' || from === '5') router.back();
      if (step === '1') router.navigate('/');
      if (step === '2') router.navigate('/gallery');
      if (step === '3') {
        const all = (await cam.files()).sort((a, b) => a.time.localeCompare(b.time));
        browsing.files = all;
        router.push({ pathname: '/view', params: { index: String(all.length - 6) } });
      }
      if (step === '4') setTimeout(() => router.navigate('/settings'), 800);
      if (step === '5') router.push('/settings/help');
    }, 500);
    return () => clearInterval(id);
  }, []);
"""))
patch('(tabs)/index.tsx',
      ("const [preview, setPreview] = useState(false);", "const [preview, setPreview] = useState(true); /* TEMP-TOUR */"))
print('TEMP-TOUR applied')
