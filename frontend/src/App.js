import "@/App.css";
import { BrowserRouter, Routes, Route } from "react-router-dom";
import { Toaster } from "sonner";
import LocationsList from "@/pages/LocationsList";
import LocationEditor from "@/pages/LocationEditor";
import LocationView from "@/pages/LocationView";
import TestPanel from "@/pages/TestPanel";

function App() {
  return (
    <div className="App">
      <BrowserRouter>
        <Routes>
          <Route path="/" element={<LocationsList />} />
          <Route path="/editor/:id" element={<LocationEditor />} />
          <Route path="/view/:id" element={<LocationView />} />
          <Route path="/test" element={<TestPanel />} />
        </Routes>
      </BrowserRouter>
      <Toaster richColors position="top-right" />
    </div>
  );
}

export default App;
