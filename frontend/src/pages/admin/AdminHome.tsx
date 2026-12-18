import { useQuery } from "@tanstack/react-query";
import { Link } from "react-router-dom";
import { adminApi } from "../../admin";
import LoadError from "../../components/LoadError";
import Page from "../../components/Page";
import { Button } from "../../components/ui/button";
import { Table, Td, Th } from "../../components/ui/table";
import { Loading } from "../../components/ui/typography";

/** Every model the panel manages. */
export default function AdminHome() {
  const models = useQuery({ queryKey: ["admin", "models"], queryFn: adminApi.models });
  return (
    <Page title="Admin" actions={<Button asChild variant="outline"><Link to="/admin/history">History</Link></Button>}>
      {models.isError && <LoadError message={`Couldn't load the admin panel: ${models.error.message}`} onRetry={() => { void models.refetch(); }} />}
      {models.isPending && <Loading />}
      {models.data && (
        <Table>
          <thead><tr><Th>Data</Th><Th>Records</Th><Th /></tr></thead>
          <tbody>
            {models.data.map((m) => (
              <tr key={m.name}>
                <Th scope="row"><Link className="underline underline-offset-4" to={`/admin/${m.name}`}>{m.label_plural}</Link></Th>
                <Td>{m.count}</Td>
                <Td><div className="flex justify-end"><Button asChild variant="outline"><Link to={`/admin/${m.name}/add`}>Add {m.label.toLowerCase()}</Link></Button></div></Td>
              </tr>
            ))}
          </tbody>
        </Table>
      )}
    </Page>
  );
}
