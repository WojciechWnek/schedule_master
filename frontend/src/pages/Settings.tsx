import { Card } from "../components/ui/card";
import { Title } from "../components/ui/typography";
import Locations from "./Locations";
import ShiftTypes from "./ShiftTypes";

export default function Settings() {
  return (
    <Card>
      <Title>Settings</Title>
      <ShiftTypes />
      <Locations />
    </Card>
  );
}
