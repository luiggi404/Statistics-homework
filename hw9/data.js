// HW9 — built-in bivariate datasets (x, y as decimal strings so the exact rational check sees the data as published).
(function (root) {
  "use strict";
  const ax = ["10", "8", "13", "9", "11", "14", "6", "4", "12", "7", "5"];
  const D = {
    cars: {
      name: "Stopping distance of cars (1920s)", X: "speed (mph)", Y: "stopping distance (ft)",
      x: "4 4 7 7 8 9 10 10 10 11 11 12 12 12 12 13 13 13 13 14 14 14 14 15 15 15 16 16 17 17 17 18 18 18 18 19 19 19 20 20 20 20 20 22 23 24 24 24 24 25".split(" "),
      y: "2 10 4 22 16 10 18 26 34 17 28 14 20 24 28 26 34 34 46 26 36 60 80 20 26 54 32 40 32 40 50 42 56 76 84 36 46 68 32 48 52 56 64 66 54 70 92 93 120 85".split(" "),
      source: "Ezekiel (1930), <i>Methods of Correlation Analysis</i>; R dataset <code>cars</code>, 50 cars.",
    },
    ans1: { name: "Anscombe I", X: "x", Y: "y", x: ax,
      y: ["8.04", "6.95", "7.58", "8.81", "8.33", "9.96", "7.24", "4.26", "10.84", "4.82", "5.68"],
      source: "Anscombe (1973), <i>Graphs in statistical analysis</i>, The American Statistician 27(1); R dataset <code>anscombe</code>." },
    ans2: { name: "Anscombe II", X: "x", Y: "y", x: ax,
      y: ["9.14", "8.14", "8.74", "8.77", "9.26", "8.10", "6.13", "3.10", "9.13", "7.26", "4.74"],
      source: "Anscombe (1973), set II." },
    ans3: { name: "Anscombe III", X: "x", Y: "y", x: ax,
      y: ["7.46", "6.77", "12.74", "7.11", "7.81", "8.84", "6.08", "5.39", "8.15", "6.42", "5.73"],
      source: "Anscombe (1973), set III." },
    ans4: { name: "Anscombe IV", X: "x", Y: "y", x: ["8", "8", "8", "8", "8", "8", "8", "19", "8", "8", "8"],
      y: ["6.58", "5.76", "7.71", "8.84", "8.47", "7.04", "5.25", "12.50", "5.56", "7.91", "6.89"],
      source: "Anscombe (1973), set IV." },
    line: { name: "Exact line y = 2x + 1", X: "x", Y: "y", x: ["1", "2", "3", "4", "5", "6"], y: ["3", "5", "7", "9", "11", "13"],
      source: "Constructed: |r| = 1, so the two regression lines coincide." },
    parab: { name: "Symmetric parabola y = x²", X: "x", Y: "y", x: ["-3", "-2", "-1", "0", "1", "2", "3"], y: ["9", "4", "1", "0", "1", "4", "9"],
      source: "Constructed: y is a function of x, but r = 0 exactly, so the lines are horizontal and vertical." },
  };
  root.HW9_DATA = D;
})(typeof window !== "undefined" ? window : globalThis);
