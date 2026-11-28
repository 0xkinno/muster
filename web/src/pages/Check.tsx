import { useParams } from "react-router-dom";
import { Page } from "../components/ui";
import { NameChecker } from "../components/SealCard";

export default function Check() {
  const { name } = useParams();
  return (
    <Page title="Check a name" kicker="No wallet needed">
      <p className="text-slate max-w-2xl mb-6">Type any .qie name and see what QIE ID says right now, straight from QIE Mainnet. This is the card Muster seals when a payer confirms a payee.</p>
      <NameChecker initial={name ?? ""} />
    </Page>
  );
}
