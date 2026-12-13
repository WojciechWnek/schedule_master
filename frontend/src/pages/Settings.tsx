import Page from "../components/Page";
import Locations from "./Locations";
import ShiftTypes from "./ShiftTypes";

export default function Settings() {
  return (
    <Page title="Settings">
      <ShiftTypes />
      <Locations />
    </Page>
  );
}
