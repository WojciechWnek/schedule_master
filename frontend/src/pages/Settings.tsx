import Page from "../components/Page";
import Locations from "./Locations";
import ShiftTypes from "./ShiftTypes";

export default function Settings() {
  return (
    <Page title="Settings">
      <div className="mt-8 grid gap-10 lg:grid-cols-2">
        <ShiftTypes />
        <Locations />
      </div>
    </Page>
  );
}
