import { Link } from "react-router";
import { Empty } from "../components/ui";

export function ComingSoon({ title, about }: { title: string; about: string }) {
  return (
    <div className="space-y-6">
      <h1 className="text-3xl">{title}</h1>
      <Empty title="Coming soon">
        {about} You can follow the work in{" "}
        <Link to="/projects" className="text-court underline underline-offset-4">
          Projects
        </Link>
        .
      </Empty>
    </div>
  );
}
