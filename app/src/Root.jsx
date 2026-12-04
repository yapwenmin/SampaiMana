import { useState } from 'react';
import App from './App.jsx';
import Landing from './components/Landing.jsx';

// Old QR codes use ?role=lapor and go straight to the phone layout.
// ?app=1 also skips the landing page. Everything else shows the landing page first.
const params = new URLSearchParams(location.search);
const skipLanding = params.get('role') === 'lapor' || params.get('app') === '1';

export default function Root() {
  const [entered, setEntered] = useState(skipLanding);
  if (entered) return <App />;
  return <Landing onStart={() => setEntered(true)} />;
}
