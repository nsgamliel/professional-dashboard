import { QueryClientProvider } from "@tanstack/react-query";
import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { createBrowserRouter, Navigate, RouterProvider } from "react-router";
import { queryClient } from "./api";
import { Shell } from "./components/Shell";
import "./index.css";
import { ComingSoon } from "./pages/ComingSoon";
import { FeaturePanel } from "./pages/FeaturePanel";
import { ProjectPage } from "./pages/ProjectPage";
import { ProjectsPage } from "./pages/ProjectsPage";

const router = createBrowserRouter([
  {
    element: <Shell />,
    children: [
      {
        path: "/",
        element: (
          <ComingSoon
            title="Home"
            about="Today's hit list and everything in your court will be here."
          />
        ),
      },
      { path: "/projects", element: <ProjectsPage /> },
      {
        path: "/projects/:projectId",
        element: <ProjectPage />,
        children: [{ path: "features/:featureId", element: <FeaturePanel /> }],
      },
      {
        path: "/applications",
        element: (
          <ComingSoon
            title="Applications"
            about="Leads, applications and interviews will be here."
          />
        ),
      },
      {
        path: "/leetcode",
        element: (
          <ComingSoon
            title="LeetCode"
            about="Problems, notes and your review schedule will be here."
          />
        ),
      },
      {
        path: "/networking",
        element: <ComingSoon title="Networking" about="Contacts and conversations will be here." />,
      },
      { path: "*", element: <Navigate to="/projects" replace /> },
    ],
  },
]);

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <QueryClientProvider client={queryClient}>
      <RouterProvider router={router} />
    </QueryClientProvider>
  </StrictMode>,
);
