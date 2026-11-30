import { HouseholdProvider } from '@/contexts/household-context';

export default function InviteLayout({ children }: { children: React.ReactNode }) {
  return <HouseholdProvider>{children}</HouseholdProvider>;
}
