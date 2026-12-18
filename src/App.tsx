import type { User } from 'firebase/auth';
import { FamilyProvider, useAuthUser, useFamilyId } from './data/store';
import { isConfigured } from './firebase';
import { Main } from './screens/Main';
import { AccessDenied, Login, Onboarding, SetupMissing, Splash } from './screens/Welcome';
import { ErrorBoundary } from './ui/ErrorBoundary';
import { ToastProvider } from './ui/kit';

export default function App() {
  if (!isConfigured) return <SetupMissing />;
  return (
    <ErrorBoundary>
      <ToastProvider>
        <AuthGate />
      </ToastProvider>
    </ErrorBoundary>
  );
}

function AuthGate() {
  const user = useAuthUser();
  if (user === undefined) return <Splash />;
  if (!user) return <Login />;
  return <FamilyGate user={user} />;
}

function FamilyGate({ user }: { user: User }) {
  const fid = useFamilyId(user.uid);
  if (fid === undefined) return <Splash />;
  if (fid === false) return <AccessDenied user={user} />;
  if (!fid) return <Onboarding user={user} />;
  return (
    <FamilyProvider
      key={fid}
      user={user}
      fid={fid}
      fallback={<Splash text="Chargement de la famille…" />}
      denied={<Onboarding user={user} notice="Vous n’avez plus accès à votre ancienne famille. Créez-en une ou rejoignez-en une avec un code." />}
    >
      <Main />
    </FamilyProvider>
  );
}
