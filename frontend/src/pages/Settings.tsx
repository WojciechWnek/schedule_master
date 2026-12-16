import Page from "../components/Page";
import Locations from "./Locations";
import ShiftTypes from "./ShiftTypes";

export default function Settings() {
  return (
    <Page title="Settings">
      <div className="mt-8 grid gap-10 lg:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
        <ShiftTypes />
        <Locations />
      </div>
    </Page>
  );
}
