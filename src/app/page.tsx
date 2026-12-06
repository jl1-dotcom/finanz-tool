"use client";
import { Dashboard } from "@/components/dashboard";
import { useStore } from "@/lib/store";
import { stateToRows } from "@/lib/dashboard-data";

export default function Page() {
  const { state, chain, byMonth } = useStore();
  return <Dashboard rows={stateToRows(state, chain, byMonth)} demo={state.demo} />;
}
