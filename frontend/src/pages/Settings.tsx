import Locations from "./Locations";
import ShiftTypes from "./ShiftTypes";

export default function Settings() {
  return (
    <div className="card">
      <h1>Settings</h1>
      <ShiftTypes />
      <Locations />
    </div>
  );
}
