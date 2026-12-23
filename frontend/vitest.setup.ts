import "@testing-library/jest-dom/vitest";
import { cleanup } from "@testing-library/react";
import { afterEach } from "vitest";

// jsdom は canvas に描けない。描いた図は、e2e テストで確かめる
HTMLCanvasElement.prototype.getContext = () => null;

afterEach(cleanup);
