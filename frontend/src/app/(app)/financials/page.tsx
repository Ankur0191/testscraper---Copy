import PillarPage from "../pillars/[slug]/page";

export const dynamic = "force-dynamic";

export default function FinancialsPage() {
  return <PillarPage params={Promise.resolve({ slug: "financial-intelligence" })} />;
}
