import Link from "next/link";
import { PageHead } from "../components/ui";

export default function NotFound() {
  return (
    <div>
      <PageHead title="Page not found" sub="This AutomationSEO page does not exist." />
      <p className="text-sm">
        <Link href="/" className="font-semibold text-primary hover:underline">
          ← Back to the free audit
        </Link>
      </p>
    </div>
  );
}
