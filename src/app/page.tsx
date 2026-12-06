import { Dashboard } from "@/components/dashboard";
import { buildDemo } from "@/lib/demo";

export default function Page() {
  return <Dashboard rows={buildDemo()} demo />;
}
