import DemoApp from "@/components/DemoApp";
import LiveApp from "@/components/LiveApp";

const live = Boolean(
  process.env.NEXT_PUBLIC_CONVEX_URL && process.env.NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY,
);
export default function Page() {
  return live ? <LiveApp /> : <DemoApp />;
}
