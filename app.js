(function () {
  "use strict";

  var DATA = window.CFOP_DATA;
  var allItems = DATA.oll.concat(DATA.pll);
  var learnAdjacentPairs = [["OLL32","OLL31"],["OLL43","OLL44"],["PLLGa","PLLGc"],["PLLGb","PLLGd"]];
  var selectedFamily = "all";
  var selectedGroup = "all";
  var currentView = "learn";
  var activeTheme = document.documentElement.dataset.theme === "dark" ? "dark" : "light";
  var lastStudyView = "learn";
  var formulasVisible = true;
  var quizKind = "formula";
  var questionCount = 20;
  var session = null;
  var mastered = readStore("cubeRecallMasteredV2", null);
  if (!Array.isArray(mastered)) {
    var oldMastered = readStore("cubeRecallMastered", []);
    mastered = (Array.isArray(oldMastered) ? oldMastered : []).map(function (id) {
      var oldCase = DATA.oll.find(function (item) { return item.sourceKey === id; });
      return oldCase ? oldCase.id : id;
    });
    writeStore("cubeRecallMasteredV2", mastered);
  }
  var bestRecord = readStore("cubeRecallBest", null);
  var flashDeck = [];
  var flashIndex = 0;
  var flashFlipped = false;
  var flashGroup = "all";
  var timerTimes = readStore("cubeRecallTimerTimesV1", []);
  if (!Array.isArray(timerTimes)) timerTimes = [];
  timerTimes = timerTimes.filter(function (time) { return typeof time === "number" && isFinite(time) && time >= 0; });
  var crossTimes = readStore("cubeRecallCrossTimesV1", []);
  if (!Array.isArray(crossTimes)) crossTimes = [];
  crossTimes = crossTimes.filter(function (record) { return record && typeof record.time === "number" && isFinite(record.time) && record.time >= 0 && typeof record.face === "string"; });
  var savedScrambles = readStore("cubeRecallSavedScramblesV1", []);
  if (!Array.isArray(savedScrambles)) savedScrambles = [];
  savedScrambles = savedScrambles.filter(function (scramble) { return typeof scramble === "string" && scramble.trim(); });
  var timerRunning = false;
  var pendingTime = null;
  var timerStartStamp = 0;
  var timerFrame = null;
  var timerKeyHeld = false;
  var timerArmed = false;
  var timerArmTimeout = null;
  var scrambleMoves = [];
  var crossScrambleMoves = [];
  var crossSolutions = null;
  var crossExpanded = false;
  var crossComputing = false;
  var crossRequestId = 0;
  var crossTimerRunning = false;
  var pendingCrossTime = null;
  var pendingCrossFace = "U";
  var crossTimerStartStamp = 0;
  var crossTimerFrame = null;
  var crossTimerKeyHeld = false;
  var crossTimerArmed = false;
  var crossTimerArmTimeout = null;
  var edgeMoveTransitions = null;

  var themeToggle = document.getElementById("themeToggle");
  var themeToggleIcon = document.getElementById("themeToggleIcon");
  var themeToggleLabel = document.getElementById("themeToggleLabel");
  var themeColorMeta = document.querySelector('meta[name="theme-color"]');

  function updateThemeToggle() {
    var isDark = activeTheme === "dark";
    document.documentElement.dataset.theme = isDark ? "dark" : "light";
    if (themeToggle) {
      themeToggle.setAttribute("aria-pressed", String(isDark));
      themeToggle.setAttribute("aria-label", isDark ? "Chuyển sang giao diện sáng" : "Chuyển sang giao diện tối");
      themeToggle.title = isDark ? "Chuyển sang giao diện sáng" : "Chuyển sang giao diện tối";
    }
    if (themeToggleIcon) themeToggleIcon.textContent = isDark ? "☀" : "☾";
    if (themeToggleLabel) themeToggleLabel.textContent = isDark ? "Giao diện sáng" : "Giao diện tối";
    if (themeColorMeta) themeColorMeta.setAttribute("content", isDark ? "#131916" : "#f7f6f1");
  }

  if (themeToggle) {
    updateThemeToggle();
    themeToggle.addEventListener("click", function () {
      activeTheme = activeTheme === "dark" ? "light" : "dark";
      updateThemeToggle();
      try { localStorage.setItem("cubeRecallThemeV1", activeTheme); } catch (error) {}
    });
  }

  var learnView = document.getElementById("learnView");
  var flashcardView = document.getElementById("flashcardView");
  var learningWorkspace = document.getElementById("learningWorkspace");
  var timerView = document.getElementById("timerView");
  var crossPracticeView = document.getElementById("crossPracticeView");
  var zbModeView = document.getElementById("zbModeView");
  var quizView = document.getElementById("quizView");
  var learnGrid = document.getElementById("learnGrid");
  var groupFilters = document.getElementById("groupFilters");
  var quizSetup = document.getElementById("quizSetup");
  var quizRun = document.getElementById("quizRun");
  var quizSummary = document.getElementById("quizSummary");

  function readStore(key, fallback) {
    try {
      var value = JSON.parse(localStorage.getItem(key));
      return value === null ? fallback : value;
    } catch (error) {
      return fallback;
    }
  }

  function writeStore(key, value) {
    try { localStorage.setItem(key, JSON.stringify(value)); } catch (error) {}
  }

  function escapeHTML(value) {
    return String(value).replace(/[&<>"']/g, function (char) {
      return {"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[char];
    });
  }

  function shuffle(list) {
    var copy = list.slice();
    for (var i = copy.length - 1; i > 0; i -= 1) {
      var j = Math.floor(Math.random() * (i + 1));
      var temp = copy[i];
      copy[i] = copy[j];
      copy[j] = temp;
    }
    return copy;
  }

  function getFamilyItems() {
    return selectedFamily === "all" ? allItems.slice() : allItems.filter(function (item) {
      return item.family === selectedFamily;
    });
  }

  var FACE_COLORS = {U:"#f8f7ef", L:"#e79b5c", F:"#65a77b", R:"#d96d5e", B:"#5c85bd", D:"#efd04e"};
  var FACE_NORMALS = {U:[0,1,0], D:[0,-1,0], F:[0,0,1], B:[0,0,-1], R:[1,0,0], L:[-1,0,0]};
  var FACE_AXES = {U:[1,1], D:[1,-1], F:[2,1], B:[2,-1], R:[0,1], L:[0,-1]};
  var CROSS_MOVE_NAMES = [];
  ["U","R","F","D","L","B"].forEach(function (face) {
    ["", "'", "2"].forEach(function (suffix) { CROSS_MOVE_NAMES.push(face + suffix); });
  });
  var CROSS_MOVE_INDEX = {};
  CROSS_MOVE_NAMES.forEach(function (move, index) { CROSS_MOVE_INDEX[move] = index; });
  var CROSS_FACES = ["U","D","F","B","L","R"];
  var CROSS_FACE_NAMES = {U:"Trắng", D:"Vàng", F:"Xanh lá", B:"Xanh dương", L:"Cam", R:"Đỏ"};
  var CROSS_REORIENTATIONS = {
    U:{axis:0, direction:-1, turns:2, notation:"x2"},
    D:{axis:0, direction:-1, turns:0, notation:""},
    F:{axis:0, direction:1, turns:1, notation:"x'"},
    B:{axis:0, direction:-1, turns:1, notation:"x"},
    L:{axis:2, direction:1, turns:1, notation:"z'"},
    R:{axis:2, direction:-1, turns:1, notation:"z"}
  };
  var EDGE_SLOTS = [
    {faces:["U","R"], position:[1,1,0]}, {faces:["U","F"], position:[0,1,1]},
    {faces:["U","L"], position:[-1,1,0]}, {faces:["U","B"], position:[0,1,-1]},
    {faces:["D","R"], position:[1,-1,0]}, {faces:["D","F"], position:[0,-1,1]},
    {faces:["D","L"], position:[-1,-1,0]}, {faces:["D","B"], position:[0,-1,-1]},
    {faces:["F","R"], position:[1,0,1]}, {faces:["F","L"], position:[-1,0,1]},
    {faces:["B","L"], position:[-1,0,-1]}, {faces:["B","R"], position:[1,0,-1]}
  ];
  var EDGE_SLOT_BY_POSITION = {};
  EDGE_SLOTS.forEach(function (slot, index) { EDGE_SLOT_BY_POSITION[slot.position.join(",")] = index; });
  var CROSS_PERMUTATION_COUNT = 12 * 11 * 10 * 9;
  var CROSS_STATE_COUNT = CROSS_PERMUTATION_COUNT * 16;
  var CROSS_RANK_WEIGHTS = [990,90,9,1];

  function formatTimer(milliseconds) {
    var totalCentiseconds = Math.max(0, Math.floor(milliseconds / 10));
    var totalSeconds = Math.floor(totalCentiseconds / 100);
    var centiseconds = String(totalCentiseconds % 100).padStart(2, "0");
    var seconds = totalSeconds % 60;
    if (totalSeconds >= 60) return Math.floor(totalSeconds / 60) + ":" + String(seconds).padStart(2, "0") + "." + centiseconds;
    return totalSeconds + "." + centiseconds;
  }

  function formatTimerAverage(milliseconds) {
    return formatTimer(Math.round(milliseconds / 10) * 10);
  }

  function renderTimerStats() {
    var last = timerTimes.length ? timerTimes[0] : null;
    var best = timerTimes.length ? Math.min.apply(Math, timerTimes) : null;
    var ao5 = null;
    var ao12 = null;
    var averageAll = null;
    if (timerTimes.length >= 5) {
      var recentFive = timerTimes.slice(0, 5).slice().sort(function (a, b) { return a - b; });
      ao5 = (recentFive[1] + recentFive[2] + recentFive[3]) / 3;
    }
    if (timerTimes.length >= 12) {
      var recentTwelve = timerTimes.slice(0, 12).slice().sort(function (a, b) { return a - b; });
      ao12 = recentTwelve.slice(1, 11).reduce(function (sum, time) { return sum + time; }, 0) / 10;
    }
    if (timerTimes.length) {
      averageAll = timerTimes.reduce(function (sum, time) { return sum + time; }, 0) / timerTimes.length;
    }
    document.getElementById("lastTime").textContent = last === null ? "—" : formatTimer(last);
    document.getElementById("bestTime").textContent = best === null ? "—" : formatTimer(best);
    document.getElementById("ao5Time").textContent = ao5 === null ? "—" : formatTimerAverage(ao5);
    document.getElementById("ao12Time").textContent = ao12 === null ? "—" : formatTimerAverage(ao12);
    document.getElementById("averageAllTime").textContent = averageAll === null ? "—" : formatTimerAverage(averageAll);
    document.getElementById("timerSolveCount").textContent = timerTimes.length + " lần giải";
    document.getElementById("timerHistory").innerHTML = timerTimes.length ? timerTimes.slice(0, 5).map(function (time, index) {
      return '<li><span>#' + (timerTimes.length - index) + '</span><b>' + formatTimer(time) + '</b></li>';
    }).join("") : '<li class="timer-history-empty">Chưa có thời gian nào được lưu.</li>';
    document.getElementById("clearTimerHistory").disabled = timerTimes.length === 0;
    if (document.getElementById("timerHistoryDialog").open) renderAllTimerHistory();
  }

  function renderAllTimerHistory() {
    document.getElementById("timerHistoryTotal").textContent = timerTimes.length + " lượt giải";
    document.getElementById("timerHistoryFull").innerHTML = timerTimes.length ? timerTimes.map(function (time, index) {
      return '<li><span>Lần #' + (timerTimes.length - index) + '</span><b>' + formatTimer(time) + '</b></li>';
    }).join("") : '<li class="timer-history-empty">Chưa có thời gian nào được lưu.</li>';
  }

  function renderSavedScrambles() {
    var list = document.getElementById("savedScrambleList");
    document.getElementById("savedScrambleCount").textContent = savedScrambles.length;
    if (!savedScrambles.length) {
      list.innerHTML = '<p class="saved-scramble-empty">Chưa có scramble nào được lưu.</p>';
      return;
    }
    list.innerHTML = savedScrambles.map(function (scramble, index) {
      return '<div class="saved-scramble-item"><span class="saved-scramble-text">' + escapeHTML(scramble) + '</span><span class="saved-scramble-actions"><button class="button button-quiet button-small" type="button" data-load-scramble="' + index + '">Dùng</button><button class="button button-quiet button-small" type="button" data-delete-scramble="' + index + '" aria-label="Xóa scramble đã lưu">×</button></span></div>';
    }).join("");
  }

  function displayScramble() {
    document.getElementById("scrambleSequence").textContent = scrambleMoves.join(" ");
    document.getElementById("scrambleLength").textContent = scrambleMoves.length + " bước";
    renderCubeImage();
  }

  function createScramble() {
    var faces = ["U","D","L","R","F","B"];
    var axisByFace = {U:1,D:1,L:0,R:0,F:2,B:2};
    var suffixes = ["", "'", "2"];
    var moves = [];
    var targetLength = 18 + Math.floor(Math.random() * 8);
    while (moves.length < targetLength) {
      var face = faces[Math.floor(Math.random() * faces.length)];
      var previousFace = moves.length ? moves[moves.length - 1].charAt(0) : "";
      if (face === previousFace || (previousFace && axisByFace[face] === axisByFace[previousFace])) continue;
      moves.push(face + suffixes[Math.floor(Math.random() * suffixes.length)]);
    }
    return moves;
  }

  function faceletPosition(face, row, column) {
    if (face === "U") return [column - 1, 1, row - 1];
    if (face === "D") return [column - 1, -1, 1 - row];
    if (face === "F") return [column - 1, 1 - row, 1];
    if (face === "B") return [1 - column, 1 - row, -1];
    if (face === "R") return [1, 1 - row, 1 - column];
    return [-1, 1 - row, column - 1];
  }

  function createSolvedStickers() {
    var stickers = [];
    ["U","L","F","R","B","D"].forEach(function (face) {
      for (var row = 0; row < 3; row += 1) {
        for (var column = 0; column < 3; column += 1) {
          stickers.push({position:faceletPosition(face, row, column), normal:FACE_NORMALS[face].slice(), color:FACE_COLORS[face]});
        }
      }
    });
    return stickers;
  }

  function rotateVector(vector, axis, direction) {
    var x = vector[0], y = vector[1], z = vector[2];
    if (axis === 0) return direction > 0 ? [x, -z, y] : [x, z, -y];
    if (axis === 1) return direction > 0 ? [z, y, -x] : [-z, y, x];
    return direction > 0 ? [-y, x, z] : [y, -x, z];
  }

  function applyScrambleMove(stickers, move) {
    var parsed = move.match(/^([URFDLBMESxyzurfdlb])(w)?(2)?(')?$/);
    if (!parsed) return;
    var notation = parsed[1];
    var face = notation.toUpperCase();
    var axis, layer, direction, isWide = !!parsed[2] || notation !== notation.toUpperCase();
    var sliceOnly = false, wholeCube = false;

    if (face === "M" || face === "E" || face === "S") {
      axis = face === "M" ? 0 : (face === "E" ? 1 : 2);
      direction = face === "S" ? -1 : 1;
      sliceOnly = true;
    } else if (notation === "x" || notation === "y" || notation === "z") {
      axis = notation === "x" ? 0 : (notation === "y" ? 1 : 2);
      direction = -1;
      wholeCube = true;
    } else {
      var axisAndLayer = FACE_AXES[face];
      if (!axisAndLayer) return;
      axis = axisAndLayer[0];
      layer = axisAndLayer[1];
      direction = -layer;
    }
    if (parsed[4]) direction *= -1;
    var turns = parsed[3] ? 2 : 1;
    for (var turn = 0; turn < turns; turn += 1) {
      stickers.forEach(function (sticker) {
        var coordinate = sticker.position[axis];
        var selected = wholeCube || (sliceOnly ? coordinate === 0 : (coordinate === layer || (isWide && coordinate === 0)));
        if (selected) {
          sticker.position = rotateVector(sticker.position, axis, direction);
          sticker.normal = rotateVector(sticker.normal, axis, direction);
        }
      });
    }
  }

  function faceletIndex(face, position) {
    var row, column;
    if (face === "U") { row = position[2] + 1; column = position[0] + 1; }
    else if (face === "D") { row = 1 - position[2]; column = position[0] + 1; }
    else if (face === "F") { row = 1 - position[1]; column = position[0] + 1; }
    else if (face === "B") { row = 1 - position[1]; column = 1 - position[0]; }
    else if (face === "R") { row = 1 - position[1]; column = 1 - position[2]; }
    else { row = 1 - position[1]; column = position[2] + 1; }
    return row * 3 + column;
  }

  function getScrambledFace(stickers, face) {
    var colors = new Array(9);
    var normal = FACE_NORMALS[face];
    stickers.forEach(function (sticker) {
      if (sticker.normal[0] === normal[0] && sticker.normal[1] === normal[1] && sticker.normal[2] === normal[2]) {
        colors[faceletIndex(face, sticker.position)] = sticker.color;
      }
    });
    return colors;
  }

  function createCubeNetMarkup(moves) {
    var stickers = createSolvedStickers();
    moves.forEach(function (move) { applyScrambleMove(stickers, move); });
    return ["U","L","F","R","B","D"].map(function (face) {
      return '<div class="net-face" data-face="' + face + '" aria-label="Mặt ' + face + '">' + getScrambledFace(stickers, face).map(function (color) {
        return '<span class="net-sticker" style="--sticker-color:' + color + '"></span>';
      }).join("") + '</div>';
    }).join("");
  }

  function renderCubeImage() {
    var cubeNet = document.getElementById("cubeNet");
    cubeNet.innerHTML = createCubeNetMarkup(scrambleMoves);
    cubeNet.setAttribute("aria-label", "Hình lưới 2D của scramble " + scrambleMoves.join(" "));
  }

  function buildEdgeMoveTransitions() {
    if (edgeMoveTransitions) return edgeMoveTransitions;
    edgeMoveTransitions = CROSS_MOVE_NAMES.map(function (move) {
      return EDGE_SLOTS.map(function (piece) {
        var transitions = new Uint8Array(EDGE_SLOTS.length * 2);
        EDGE_SLOTS.forEach(function (slot, slotIndex) {
          [0,1].forEach(function (orientation) {
            var firstFace = slot.faces[orientation ? 1 : 0];
            var secondFace = slot.faces[orientation ? 0 : 1];
            var stickers = [
              {position:slot.position.slice(), normal:FACE_NORMALS[firstFace].slice(), color:FACE_COLORS[piece.faces[0]]},
              {position:slot.position.slice(), normal:FACE_NORMALS[secondFace].slice(), color:FACE_COLORS[piece.faces[1]]}
            ];
            applyScrambleMove(stickers, move);
            var destinationIndex = EDGE_SLOT_BY_POSITION[stickers[0].position.join(",")];
            var destination = EDGE_SLOTS[destinationIndex];
            var destinationOrientation = stickers[0].normal.join(",") === FACE_NORMALS[destination.faces[0]].join(",") ? 0 : 1;
            transitions[slotIndex * 2 + orientation] = destinationIndex * 2 + destinationOrientation;
          });
        });
        return transitions;
      });
    });
    return edgeMoveTransitions;
  }

  function rankCrossPositions(first, second, third, fourth) {
    var secondRank = second - (second > first ? 1 : 0);
    var thirdRank = third - (third > first ? 1 : 0) - (third > second ? 1 : 0);
    var fourthRank = fourth - (fourth > first ? 1 : 0) - (fourth > second ? 1 : 0) - (fourth > third ? 1 : 0);
    return first * CROSS_RANK_WEIGHTS[0] + secondRank * CROSS_RANK_WEIGHTS[1] + thirdRank * CROSS_RANK_WEIGHTS[2] + fourthRank;
  }

  function selectUnusedEdge(index, usedMask) {
    for (var edge = 0; edge < EDGE_SLOTS.length; edge += 1) {
      if (usedMask & (1 << edge)) continue;
      if (index === 0) return edge;
      index -= 1;
    }
    return 0;
  }

  function decodeCrossPositions(rank) {
    var positions = [];
    var remainder = rank;
    var firstIndex = Math.floor(remainder / CROSS_RANK_WEIGHTS[0]);
    remainder %= CROSS_RANK_WEIGHTS[0];
    var first = selectUnusedEdge(firstIndex, 0);
    positions.push(first);
    var usedMask = 1 << first;
    var secondIndex = Math.floor(remainder / CROSS_RANK_WEIGHTS[1]);
    remainder %= CROSS_RANK_WEIGHTS[1];
    var second = selectUnusedEdge(secondIndex, usedMask);
    positions.push(second);
    usedMask |= 1 << second;
    var thirdIndex = Math.floor(remainder / CROSS_RANK_WEIGHTS[2]);
    remainder %= CROSS_RANK_WEIGHTS[2];
    var third = selectUnusedEdge(thirdIndex, usedMask);
    positions.push(third);
    usedMask |= 1 << third;
    positions.push(selectUnusedEdge(remainder, usedMask));
    return positions;
  }

  function encodeCrossState(positions, orientations) {
    var orientationMask = orientations[0] | (orientations[1] << 1) | (orientations[2] << 2) | (orientations[3] << 3);
    return rankCrossPositions(positions[0], positions[1], positions[2], positions[3]) * 16 + orientationMask;
  }

  function buildCrossDistanceMap(pieceIds, goalState, requestId) {
    return new Promise(function (resolve) {
      var transitions = buildEdgeMoveTransitions();
      var distances = new Uint8Array(CROSS_STATE_COUNT);
      distances.fill(255);
      var queue = new Int32Array(CROSS_STATE_COUNT);
      var goal = encodeCrossState(goalState.positions, goalState.orientations);
      distances[goal] = 0;
      queue[0] = goal;
      var head = 0;
      var tail = 1;

      function processBatch() {
        if (requestId !== crossRequestId) { resolve(null); return; }
        var batchEnd = Math.min(tail, head + 2400);
        while (head < batchEnd) {
          var state = queue[head++];
          var permutationRank = Math.floor(state / 16);
          var orientationMask = state & 15;
          var positions = decodeCrossPositions(permutationRank);
          var currentDistance = distances[state];
          for (var moveIndex = 0; moveIndex < CROSS_MOVE_NAMES.length; moveIndex += 1) {
            var transition0 = transitions[moveIndex][pieceIds[0]][positions[0] * 2 + (orientationMask & 1)];
            var transition1 = transitions[moveIndex][pieceIds[1]][positions[1] * 2 + ((orientationMask >> 1) & 1)];
            var transition2 = transitions[moveIndex][pieceIds[2]][positions[2] * 2 + ((orientationMask >> 2) & 1)];
            var transition3 = transitions[moveIndex][pieceIds[3]][positions[3] * 2 + ((orientationMask >> 3) & 1)];
            var next0 = transition0 >> 1, next1 = transition1 >> 1, next2 = transition2 >> 1, next3 = transition3 >> 1;
            var nextOrientations = (transition0 & 1) | ((transition1 & 1) << 1) | ((transition2 & 1) << 2) | ((transition3 & 1) << 3);
            var nextState = rankCrossPositions(next0, next1, next2, next3) * 16 + nextOrientations;
            if (distances[nextState] === 255) {
              distances[nextState] = currentDistance + 1;
              queue[tail++] = nextState;
            }
          }
        }
        if (head < tail) window.setTimeout(processBatch, 0);
        else resolve(distances);
      }

      processBatch();
    });
  }

  function scrambleCrossState(pieceIds, moves, transitions) {
    var positions = pieceIds.slice();
    var orientations = [0,0,0,0];
    for (var moveIndex = 0; moveIndex < moves.length; moveIndex += 1) {
      var transitionIndex = CROSS_MOVE_INDEX[moves[moveIndex]];
      if (transitionIndex === undefined) return null;
      for (var pieceIndex = 0; pieceIndex < 4; pieceIndex += 1) {
        var encoded = transitions[transitionIndex][pieceIds[pieceIndex]][positions[pieceIndex] * 2 + orientations[pieceIndex]];
        positions[pieceIndex] = encoded >> 1;
        orientations[pieceIndex] = encoded & 1;
      }
    }
    return {positions:positions, orientations:orientations};
  }

  function rotateCrossVector(vector, face) {
    var orientation = CROSS_REORIENTATIONS[face];
    var result = vector.slice();
    for (var turn = 0; turn < orientation.turns; turn += 1) result = rotateVector(result, orientation.axis, orientation.direction);
    return result;
  }

  function rotateCrossEdgeState(pieceId, positionIndex, orientation, face) {
    var slot = EDGE_SLOTS[positionIndex];
    var firstStickerFace = slot.faces[orientation ? 1 : 0];
    var rotatedPosition = rotateCrossVector(slot.position, face);
    var rotatedNormal = rotateCrossVector(FACE_NORMALS[firstStickerFace], face);
    var destinationIndex = EDGE_SLOT_BY_POSITION[rotatedPosition.join(",")];
    var destination = EDGE_SLOTS[destinationIndex];
    var destinationOrientation = rotatedNormal.join(",") === FACE_NORMALS[destination.faces[0]].join(",") ? 0 : 1;
    return {position:destinationIndex, orientation:destinationOrientation};
  }

  function reorientCrossState(pieceIds, state, face) {
    var positions = [];
    var orientations = [];
    for (var index = 0; index < pieceIds.length; index += 1) {
      var orientedEdge = rotateCrossEdgeState(pieceIds[index], state.positions[index], state.orientations[index], face);
      positions.push(orientedEdge.position);
      orientations.push(orientedEdge.orientation);
    }
    return {positions:positions, orientations:orientations};
  }

  function getOrientedCrossGoal(pieceIds, face) {
    var positions = [];
    var orientations = [];
    pieceIds.forEach(function (pieceId) {
      var orientedEdge = rotateCrossEdgeState(pieceId, pieceId, 0, face);
      positions.push(orientedEdge.position);
      orientations.push(orientedEdge.orientation);
    });
    return {positions:positions, orientations:orientations};
  }

  function rotateCrossMoveAroundDown(move, turns) {
    var vector = FACE_NORMALS[move.charAt(0)].slice();
    for (var turn = 0; turn < turns; turn += 1) vector = rotateVector(vector, 1, 1);
    var rotatedFace = Object.keys(FACE_NORMALS).find(function (face) {
      return FACE_NORMALS[face].join(",") === vector.join(",");
    });
    return rotatedFace + move.slice(1);
  }

  function rotateCrossAlgorithmAroundDown(moves, turns) {
    return moves.map(function (move) { return rotateCrossMoveAroundDown(move, turns); });
  }

  function getCrossFrontFace(targetFace, turnsAroundDown) {
    var frontVector = [0,0,1];
    var frontFace = Object.keys(FACE_NORMALS).find(function (face) {
      var vector = rotateCrossVector(FACE_NORMALS[face], targetFace);
      for (var turn = 0; turn < turnsAroundDown; turn += 1) vector = rotateVector(vector, 1, 1);
      return vector.join(",") === frontVector.join(",");
    });
    return frontFace;
  }

  function chooseCrossOrientation(moves, targetFace) {
    var best = null;
    for (var turns = 0; turns < 4; turns += 1) {
      var candidate = rotateCrossAlgorithmAroundDown(moves, turns);
      var backTurns = candidate.filter(function (move) { return move.charAt(0) === "B"; }).length;
      var notation = candidate.join(" ");
      if (!best || backTurns < best.backTurns || (backTurns === best.backTurns && notation < best.notation)) {
        best = {moves:candidate, frontFace:getCrossFrontFace(targetFace, turns), backTurns:backTurns, notation:notation};
      }
    }
    return best;
  }

  function solveCrossFromDistances(pieceIds, startState, distances) {
    var positions = startState.positions.slice();
    var orientations = startState.orientations.slice();
    var transitions = buildEdgeMoveTransitions();
    var state = encodeCrossState(positions, orientations);
    if (distances[state] === 255) return null;
    var solution = [];
    var guard = 0;
    while (distances[state] > 0 && guard < 20) {
      var nextDistance = distances[state] - 1;
      var found = false;
      for (var moveIndex = 0; moveIndex < CROSS_MOVE_NAMES.length; moveIndex += 1) {
        var nextPositions = [];
        var nextOrientations = [];
        for (var pieceIndex = 0; pieceIndex < 4; pieceIndex += 1) {
          var encoded = transitions[moveIndex][pieceIds[pieceIndex]][positions[pieceIndex] * 2 + orientations[pieceIndex]];
          nextPositions.push(encoded >> 1);
          nextOrientations.push(encoded & 1);
        }
        var nextState = encodeCrossState(nextPositions, nextOrientations);
        if (distances[nextState] === nextDistance) {
          solution.push(CROSS_MOVE_NAMES[moveIndex]);
          positions = nextPositions;
          orientations = nextOrientations;
          state = nextState;
          found = true;
          break;
        }
      }
      if (!found) return null;
      guard += 1;
    }
    return distances[state] === 0 ? solution : null;
  }

  async function calculateCrossSolutions(requestId, moves, targetFace) {
    var moveList = moves.map(function (move) { return CROSS_MOVE_INDEX[move]; });
    if (moveList.some(function (moveIndex) { return moveIndex === undefined; })) return {error:"Scramble này có nước xoay chưa được hỗ trợ."};
    var transitions = buildEdgeMoveTransitions();
    var results = [];
    var facesToSolve = targetFace === "all" ? CROSS_FACES.slice() : [targetFace];
    for (var faceIndex = 0; faceIndex < facesToSolve.length; faceIndex += 1) {
      if (requestId !== crossRequestId) return null;
      var face = facesToSolve[faceIndex];
      var pieceIds = EDGE_SLOTS.map(function (slot, index) { return slot.faces.indexOf(face) !== -1 ? index : -1; }).filter(function (index) { return index !== -1; });
      document.getElementById("crossGuideStatus").textContent = targetFace === "all" ? "Đang tìm lời giải tối ưu " + (faceIndex + 1) + "/6 · Cross " + CROSS_FACE_NAMES[face] + "..." : "Đang tìm lời giải tối ưu cho Cross " + CROSS_FACE_NAMES[face] + "...";
      var startState = scrambleCrossState(pieceIds, moveList.map(function (moveIndex) { return CROSS_MOVE_NAMES[moveIndex]; }), transitions);
      var orientedStartState = startState ? reorientCrossState(pieceIds, startState, face) : null;
      var goalState = getOrientedCrossGoal(pieceIds, face);
      var distances = await buildCrossDistanceMap(pieceIds, goalState, requestId);
      if (!distances || requestId !== crossRequestId) return null;
      var shortestSolution = orientedStartState ? solveCrossFromDistances(pieceIds, orientedStartState, distances) : null;
      if (!shortestSolution) return {error:"Không dựng được lời giải Cross cho scramble này."};
      var chosenOrientation = chooseCrossOrientation(shortestSolution, face);
      results.push({face:face, name:CROSS_FACE_NAMES[face], frontFace:chosenOrientation.frontFace, moves:chosenOrientation.moves});
    }
    return results;
  }

  function renderCrossSolutions() {
    var results = document.getElementById("crossGuideResults");
    if (!crossSolutions || !Array.isArray(crossSolutions)) return;
    results.innerHTML = crossSolutions.map(function (item) {
      var moveCount = item.moves.length;
      var formula = moveCount ? item.moves.join(" ") : "Cross đã hoàn thành";
      var orientationText = "Giữ tâm " + item.name + " ở D và tâm " + CROSS_FACE_NAMES[item.frontFace] + " hướng về F để khớp công thức.";
      return '<article class="cross-solution-card"><div class="cross-solution-heading"><span><i style="--cross-color:' + FACE_COLORS[item.face] + '"></i><b>Cross ' + item.name + '</b><small>mặt D</small></span><strong>' + moveCount + ' lượt</strong></div><p class="cross-orientation">' + escapeHTML(orientationText) + '</p><code>' + escapeHTML(formula) + '</code></article>';
    }).join("") + '<p class="cross-solution-note">Scramble và hình vẫn theo hướng chuẩn U trắng, F xanh lá. Khi giải, màu Cross đã ở D; mặt F được chọn theo hướng công thức, không cố định xanh lá. Bốn hướng xoay quanh D đều được xét; các lời giải cùng ngắn theo HTM, mỗi lượt 180° (ký hiệu 2) tính là 1. Nếu bằng số lượt, app ưu tiên cách ít dùng mặt B hơn.</p>';
  }

  function setCrossGuideExpanded(expanded) {
    crossExpanded = expanded;
    var toggle = document.getElementById("toggleCrossGuide");
    var results = document.getElementById("crossGuideResults");
    results.classList.toggle("hidden", !expanded);
    toggle.setAttribute("aria-expanded", String(expanded));
    toggle.textContent = crossComputing && expanded ? "Đang tính lời giải..." : (expanded ? "Ẩn lời giải" : "Hiện lời giải");
    if (!expanded) return;
    if (crossSolutions) {
      renderCrossSolutions();
      return;
    }
    if (crossComputing) return;
    crossComputing = true;
    var targetFace = document.getElementById("crossColorSelect").value;
    var targetLabel = targetFace === "all" ? "cả 6 màu" : "Cross " + CROSS_FACE_NAMES[targetFace];
    document.getElementById("crossGuideStatus").textContent = "Đang chuẩn bị tìm lời giải ngắn nhất cho " + targetLabel + "...";
    results.innerHTML = '<p class="cross-guide-loading">Đang tính lời giải tối ưu cho ' + escapeHTML(targetLabel) + '...</p>';
    var requestId = crossRequestId;
    var moves = crossScrambleMoves.slice();
    calculateCrossSolutions(requestId, moves, targetFace).then(function (solutions) {
      if (requestId !== crossRequestId) return;
      crossComputing = false;
      if (solutions && solutions.error) {
        document.getElementById("crossGuideStatus").textContent = solutions.error;
        results.innerHTML = '<p class="cross-guide-loading">' + escapeHTML(solutions.error) + '</p>';
      } else if (solutions) {
        crossSolutions = solutions;
        document.getElementById("crossGuideStatus").textContent = "Đã tìm lời giải ngắn nhất. Màu cần giải được đặt ở D theo hướng dẫn bên dưới.";
        renderCrossSolutions();
      }
      toggle.textContent = crossExpanded ? "Ẩn lời giải" : "Hiện lời giải";
    }).catch(function () {
      if (requestId !== crossRequestId) return;
      crossComputing = false;
      document.getElementById("crossGuideStatus").textContent = "Có lỗi khi tính lời giải Cross. Hãy thử lại.";
      results.innerHTML = '<p class="cross-guide-loading">Có lỗi khi tính lời giải Cross. Hãy thử lại.</p>';
      toggle.textContent = crossExpanded ? "Ẩn lời giải" : "Hiện lời giải";
    });
  }

  function resetCrossGuidance() {
    crossRequestId += 1;
    crossSolutions = null;
    crossExpanded = false;
    crossComputing = false;
    document.getElementById("crossGuideResults").innerHTML = "";
    document.getElementById("crossGuideResults").classList.add("hidden");
    document.getElementById("crossGuideStatus").textContent = "Chọn màu Cross, giữ tâm màu đó ở D, tự giải trước rồi bấm “Hiện lời giải”.";
    var toggle = document.getElementById("toggleCrossGuide");
    toggle.setAttribute("aria-expanded", "false");
    toggle.textContent = "Hiện lời giải";
  }

  function displayCrossScramble() {
    document.getElementById("crossScrambleSequence").textContent = crossScrambleMoves.join(" ");
    document.getElementById("crossScrambleLength").textContent = crossScrambleMoves.length + " bước";
    var cubeNet = document.getElementById("crossCubeNet");
    cubeNet.innerHTML = createCubeNetMarkup(crossScrambleMoves);
    cubeNet.setAttribute("aria-label", "Hình lưới 2D của scramble Cross " + crossScrambleMoves.join(" "));
    resetCrossGuidance();
  }

  function newCrossScramble() {
    if (crossTimerRunning || pendingCrossTime !== null) return;
    crossScrambleMoves = createScramble();
    displayCrossScramble();
  }

  function newScramble() {
    if (timerRunning || pendingTime !== null) return;
    scrambleMoves = createScramble();
    displayScramble();
  }

  function saveCurrentScramble(button) {
    if (!scrambleMoves.length) return;
    var scramble = scrambleMoves.join(" ");
    if (savedScrambles.indexOf(scramble) === -1) {
      savedScrambles.unshift(scramble);
      savedScrambles = savedScrambles.slice(0, 100);
      writeStore("cubeRecallSavedScramblesV1", savedScrambles);
      renderSavedScrambles();
    }
    var originalText = button.innerHTML;
    button.innerHTML = 'Đã lưu ✓';
    window.setTimeout(function () { if (document.body.contains(button)) button.innerHTML = originalText; }, 1200);
  }

  function clearTimerHistory() {
    if (!timerTimes.length || !window.confirm("Xóa toàn bộ lịch sử thời gian giải?")) return;
    timerTimes = [];
    writeStore("cubeRecallTimerTimesV1", timerTimes);
    document.getElementById("timerReadout").textContent = "0.00";
    document.getElementById("timerStatus").textContent = "Đã xóa lịch sử thời gian giải.";
    renderTimerStats();
  }

  function updateTimerMode() {
    var panel = document.getElementById("timerPanel");
    panel.classList.toggle("is-running", timerRunning);
    panel.classList.toggle("is-ready", timerKeyHeld && timerArmed && !timerRunning);
    document.getElementById("newScramble").disabled = timerRunning || pendingTime !== null;
    var button = document.getElementById("timerStart");
    button.innerHTML = timerRunning ? 'Dừng solve <span aria-hidden="true">■</span>' : (pendingTime !== null ? 'Chọn lưu hoặc bỏ lượt' : 'Bắt đầu giải <span aria-hidden="true">↗</span>');
    button.disabled = pendingTime !== null || crossTimerRunning || pendingCrossTime !== null;
    button.setAttribute("aria-label", timerRunning ? "Dừng thời gian" : (pendingTime !== null ? "Chọn lưu hoặc bỏ thời gian vừa giải" : "Bắt đầu giải bấm giờ"));
    document.getElementById("pendingSolveActions").classList.toggle("hidden", pendingTime === null);
  }

  function startTimer() {
    if (timerRunning || pendingTime !== null || crossTimerRunning || pendingCrossTime !== null) return;
    timerRunning = true;
    timerStartStamp = performance.now();
    document.getElementById("timerStatus").textContent = "Đang giải · nhấn Space hoặc bấm nút để dừng.";
    updateTimerMode();
    tickTimer();
  }

  function tickTimer() {
    if (!timerRunning) return;
    document.getElementById("timerReadout").textContent = formatTimer(performance.now() - timerStartStamp);
    timerFrame = window.requestAnimationFrame(tickTimer);
  }

  function stopTimer() {
    if (!timerRunning) return;
    var elapsed = Math.round((performance.now() - timerStartStamp) / 10) * 10;
    timerRunning = false;
    if (timerFrame) window.cancelAnimationFrame(timerFrame);
    timerFrame = null;
    pendingTime = elapsed;
    document.getElementById("timerReadout").textContent = formatTimer(elapsed);
    document.getElementById("timerStatus").textContent = "Solve dừng · chọn Lưu thời gian hoặc Bỏ lượt. Scramble hiện tại vẫn được giữ.";
    updateTimerMode();
  }

  function savePendingSolve() {
    if (pendingTime === null) return;
    timerTimes.unshift(pendingTime);
    writeStore("cubeRecallTimerTimesV1", timerTimes);
    pendingTime = null;
    document.getElementById("timerStatus").textContent = "Đã lưu thời gian · scramble hiện tại vẫn được giữ.";
    updateTimerMode();
    renderTimerStats();
  }

  function discardPendingSolve() {
    if (pendingTime === null) return;
    pendingTime = null;
    document.getElementById("timerStatus").textContent = "Đã bỏ lượt này · thời gian không được lưu.";
    updateTimerMode();
  }

  function cancelTimerArm() {
    timerKeyHeld = false;
    timerArmed = false;
    if (timerArmTimeout) window.clearTimeout(timerArmTimeout);
    timerArmTimeout = null;
    updateTimerMode();
  }

  function renderCrossTimerHistory() {
    var best = crossTimes.length ? Math.min.apply(Math, crossTimes.map(function (record) { return record.time; })) : null;
    document.getElementById("crossSolveCount").textContent = crossTimes.length;
    document.getElementById("crossBestTime").textContent = best === null ? "—" : formatTimer(best);
    document.getElementById("clearCrossHistory").disabled = crossTimes.length === 0;
    document.getElementById("crossTimerHistory").innerHTML = crossTimes.length ? crossTimes.slice(0, 8).map(function (record, index) {
      return '<li><span>#' + (crossTimes.length - index) + ' · Cross ' + escapeHTML(CROSS_FACE_NAMES[record.face] || record.face) + '</span><b>' + formatTimer(record.time) + '</b></li>';
    }).join("") : '<li class="timer-history-empty">Chưa có thời gian Cross nào được lưu.</li>';
  }

  function updateCrossTimerMode() {
    var panel = document.getElementById("crossTimerPanel");
    var targetFace = document.getElementById("crossColorSelect").value;
    panel.classList.toggle("is-running", crossTimerRunning);
    panel.classList.toggle("is-ready", crossTimerKeyHeld && crossTimerArmed && !crossTimerRunning);
    document.getElementById("crossNewScramble").disabled = crossTimerRunning || pendingCrossTime !== null;
    document.getElementById("crossColorSelect").disabled = crossTimerRunning || pendingCrossTime !== null;
    var button = document.getElementById("crossTimerStart");
    button.innerHTML = crossTimerRunning ? 'Dừng Cross <span aria-hidden="true">■</span>' : (pendingCrossTime !== null ? 'Chọn lưu hoặc bỏ lượt' : 'Bắt đầu Cross <span aria-hidden="true">↗</span>');
    button.disabled = pendingCrossTime !== null || timerRunning || pendingTime !== null || targetFace === "all";
    document.getElementById("crossPendingActions").classList.toggle("hidden", pendingCrossTime === null);
    if (targetFace === "all" && !crossTimerRunning && pendingCrossTime === null) document.getElementById("crossTimerStatus").textContent = "Chọn một màu cụ thể để bấm giờ; “Tất cả 6 màu” chỉ dùng để xem lời giải.";
    updateTimerMode();
  }

  function startCrossTimer() {
    if (crossTimerRunning || pendingCrossTime !== null || timerRunning || pendingTime !== null || document.getElementById("crossColorSelect").value === "all") return;
    crossTimerRunning = true;
    crossTimerStartStamp = performance.now();
    document.getElementById("crossTimerStatus").textContent = "Đang giải Cross · nhấn Space hoặc bấm nút để dừng.";
    updateCrossTimerMode();
    tickCrossTimer();
  }

  function tickCrossTimer() {
    if (!crossTimerRunning) return;
    document.getElementById("crossTimerReadout").textContent = formatTimer(performance.now() - crossTimerStartStamp);
    crossTimerFrame = window.requestAnimationFrame(tickCrossTimer);
  }

  function stopCrossTimer() {
    if (!crossTimerRunning) return;
    pendingCrossTime = Math.round((performance.now() - crossTimerStartStamp) / 10) * 10;
    pendingCrossFace = document.getElementById("crossColorSelect").value;
    crossTimerRunning = false;
    if (crossTimerFrame) window.cancelAnimationFrame(crossTimerFrame);
    crossTimerFrame = null;
    document.getElementById("crossTimerReadout").textContent = formatTimer(pendingCrossTime);
    document.getElementById("crossTimerStatus").textContent = "Cross hoàn tất · chọn lưu hoặc bỏ lượt. Scramble vẫn được giữ.";
    updateCrossTimerMode();
  }

  function savePendingCrossTime() {
    if (pendingCrossTime === null) return;
    crossTimes.unshift({time:pendingCrossTime, face:pendingCrossFace});
    crossTimes = crossTimes.slice(0, 500);
    writeStore("cubeRecallCrossTimesV1", crossTimes);
    pendingCrossTime = null;
    document.getElementById("crossTimerStatus").textContent = "Đã lưu thời gian Cross · scramble hiện tại vẫn được giữ.";
    updateCrossTimerMode();
    renderCrossTimerHistory();
  }

  function discardPendingCrossTime() {
    if (pendingCrossTime === null) return;
    pendingCrossTime = null;
    document.getElementById("crossTimerStatus").textContent = "Đã bỏ lượt này · thời gian Cross không được lưu.";
    updateCrossTimerMode();
  }

  function cancelCrossTimerArm() {
    crossTimerKeyHeld = false;
    crossTimerArmed = false;
    if (crossTimerArmTimeout) window.clearTimeout(crossTimerArmTimeout);
    crossTimerArmTimeout = null;
    updateCrossTimerMode();
  }

  function clearCrossTimerHistory() {
    if (!crossTimes.length || !window.confirm("Xóa toàn bộ lịch sử thời gian Cross?")) return;
    crossTimes = [];
    writeStore("cubeRecallCrossTimesV1", crossTimes);
    document.getElementById("crossTimerReadout").textContent = "0.00";
    document.getElementById("crossTimerStatus").textContent = "Đã xóa lịch sử thời gian Cross.";
    renderCrossTimerHistory();
  }

  function updatePersonalStats() {
    var count = mastered.filter(function (id) {
      return allItems.some(function (item) { return item.id === id; });
    }).length;
    document.getElementById("masteredCount").textContent = count + " / 78";
    document.getElementById("bestScore").textContent = bestRecord ? bestRecord.percent + "%" : "—";
  }

  function renderGroupFilters() {
    var groups = [];
    var familyItems = getFamilyItems();
    familyItems.forEach(function (item) {
      if (groups.indexOf(item.group) === -1) groups.push(item.group);
    });
    var html = '<label class="case-filter-control"><span>Nhóm</span><select id="groupSelect" aria-label="Lọc trường hợp theo nhóm">' +
      '<option value="all">Tất cả nhóm (' + familyItems.length + ')</option>';
    groups.forEach(function (group) {
      var count = familyItems.filter(function (item) { return item.group === group; }).length;
      html += '<option value="' + escapeHTML(group) + '"' + (selectedGroup === group ? ' selected' : '') + '>' + escapeHTML(group) + ' (' + count + ')</option>';
    });
    html += '</select></label>' +
      '<label class="case-filter-control case-jump-control"><span>Đi tới case</span><select id="caseJumpSelect" aria-label="Đi tới OLL hoặc PLL cụ thể">' +
      '<option value="">Chọn mã OLL / PLL...</option>' + familyItems.map(function (item) {
        return '<option value="' + escapeHTML(item.id) + '">' + escapeHTML(item.label) + ' · ' + escapeHTML(item.group) + '</option>';
      }).join("") + '</select></label>';
    groupFilters.innerHTML = html;
  }

  function renderFlashGroupSelect() {
    var select = document.getElementById("flashGroupSelect");
    var groups = [];
    getFamilyItems().forEach(function (item) {
      if (groups.indexOf(item.group) === -1) groups.push(item.group);
    });
    if (flashGroup !== "all" && groups.indexOf(flashGroup) === -1) flashGroup = "all";
    select.innerHTML = '<option value="all">Tất cả nhóm</option>' + groups.map(function (group) {
      return '<option value="' + escapeHTML(group) + '">' + escapeHTML(group) + '</option>';
    }).join("");
    select.value = flashGroup;
  }

  function rebuildFlashDeck(shouldShuffle) {
    flashDeck = getFamilyItems().filter(function (item) {
      return flashGroup === "all" || item.group === flashGroup;
    });
    if (shouldShuffle) flashDeck = shuffle(flashDeck);
    flashIndex = 0;
    flashFlipped = false;
    renderFlashcard();
  }

  function renderFlashcard() {
    if (!flashDeck.length) return;
    var item = flashDeck[flashIndex];
    var card = document.getElementById("flashCard");
    var image = document.getElementById("flashImage");
    var fallback = document.querySelector(".flash-image-fallback");
    image.style.display = "";
    fallback.classList.add("hidden");
    image.alt = "Hình minh họa " + item.label;
    image.onerror = function () {
      image.style.display = "none";
      fallback.classList.remove("hidden");
    };
    image.src = getCaseImage(item);
    image.style.transform = imageTransform(item);
    document.getElementById("flashFrontFamily").textContent = item.family;
    document.getElementById("flashBackFamily").textContent = item.family;
    document.getElementById("flashBackLabel").textContent = item.label;
    document.getElementById("flashBackGroup").textContent = item.group;
    document.getElementById("flashFormula").textContent = getPrimaryFormula(item);
    var formulaOrigin = document.getElementById("flashFormulaOrigin");
    var primaryMirror = getPrimaryMirrorConfig(item);
    formulaOrigin.classList.toggle("hidden", !primaryMirror);
    formulaOrigin.textContent = primaryMirror ? "Mirror từ " + findItem(primaryMirror.from).label : "";
    document.getElementById("flashPosition").textContent = String(flashIndex + 1).padStart(2, "0") + " / " + String(flashDeck.length).padStart(2, "0");
    document.getElementById("flashRemaining").textContent = flashDeck.length + " thẻ";
    document.getElementById("flashProgress").style.width = ((flashIndex + 1) / flashDeck.length * 100) + "%";
    document.getElementById("flashInner").classList.toggle("flipped", flashFlipped);
    card.setAttribute("aria-pressed", flashFlipped ? "true" : "false");
    card.setAttribute("aria-label", flashFlipped ? "Đang xem công thức; lật lại để xem hình" : "Lật thẻ để xem công thức");
    document.getElementById("flashReveal").innerHTML = (flashFlipped ? "Xem hình " : "Lật thẻ ") + '<span aria-hidden="true">↻</span>';
    var markButton = document.getElementById("flashMarkMastered");
    var isMastered = mastered.indexOf(item.id) !== -1;
    markButton.classList.toggle("mastered-active", isMastered);
    markButton.textContent = isMastered ? "✓ Đã thuộc" : "+ Đã thuộc";
  }

  function flipFlashcard() {
    flashFlipped = !flashFlipped;
    renderFlashcard();
  }

  function moveFlashcard(direction) {
    if (!flashDeck.length) return;
    flashIndex = (flashIndex + direction + flashDeck.length) % flashDeck.length;
    flashFlipped = false;
    renderFlashcard();
  }

  function getMirrorItem(family, code) {
    var collection = family === "OLL" ? DATA.oll : DATA.pll;
    var label = family === "OLL" ? "OLL " + code : "PLL " + code;
    return collection.find(function (item) { return item.label === label; });
  }

  function mirrorAlgorithm(algorithm) {
    var swappedFaces = {R:"L", L:"R", r:"l", l:"r"};
    return algorithm.replace(/([RLUDFBrludfbMESxyz])([w]?)(2)?(')?/g, function (token, face, wide, half, prime) {
      var mirroredFace = swappedFaces[face] || face;
      var reversesTurn = face !== "x" && face !== "M";
      var outputPrime = half ? "" : ((!!prime !== reversesTurn) ? "'" : "");
      return mirroredFace + (wide || "") + (half || "") + outputPrime;
    });
  }

  function invertAlgorithm(algorithm) {
    var moves = algorithm.match(/[URFDLBMESxyzurfdlb](?:w)?(?:2)?'?/g) || [];
    return moves.reverse().map(function (move) {
      if (move.indexOf("2") !== -1) return move.replace("'", "");
      return move.slice(-1) === "'" ? move.slice(0, -1) : move + "'";
    }).join(" ");
  }

  function getPrimaryMirrorConfig(item) {
    return (DATA.primaryMirrorCases || {})[item.id] || null;
  }

  function getPrimaryFormula(item) {
    var config = getPrimaryMirrorConfig(item);
    if (config && item.formula) return item.formula;
    var source = config ? findItem(config.from) : null;
    return source ? mirrorAlgorithm(source.formula) : item.formula;
  }

  function imageTransform(item) {
    var config = getPrimaryMirrorConfig(item);
    var transforms = [];
    var rotation = config && config.imageRotation ? config.imageRotation : item.imageRotation;
    if (config && config.imageRotateBeforeFlip) {
      if (rotation) transforms.push("rotate(" + rotation + "deg)");
      if (config.imageFlipX) transforms.push("scaleX(-1)");
    } else {
      if (config && config.imageFlipX) transforms.push("scaleX(-1)");
      if (rotation) transforms.push("rotate(" + rotation + "deg)");
    }
    return transforms.join(" ");
  }

  function getCaseImage(item) {
    var config = getPrimaryMirrorConfig(item);
    var source = config && config.imageFrom ? findItem(config.imageFrom) : null;
    return source ? source.image : item.image;
  }

  function getMirrorPartners(item) {
    var code = item.label.slice(4);
    var partners = [];
    (DATA.mirrorPairs[item.family] || []).forEach(function (pair) {
      var partnerCode = pair[0] === code ? pair[1] : (pair[1] === code ? pair[0] : null);
      var partner = partnerCode ? getMirrorItem(item.family, partnerCode) : null;
      if (partner && partners.indexOf(partner) === -1) partners.push(partner);
    });
    return partners;
  }

  function renderInlineMirrors(item) {
    var partners = getMirrorPartners(item);
    if (!partners.length) return "";
    return '<div class="mirror-inline-list" aria-label="Các trường hợp mirror của ' + escapeHTML(item.label) + '">' +
      partners.map(function (partner) {
        var formulaClass = "mirror-inline-formula" + (formulasVisible ? "" : " is-hidden");
        var referenceClass = formulasVisible ? "" : " class=\"is-hidden\"";
        return '<div class="mirror-inline">' +
          '<div class="mirror-inline-image"><img loading="lazy" src="' + escapeHTML(getCaseImage(partner)) + '" alt="Hình minh họa ' + escapeHTML(partner.label) + '" style="transform:' + imageTransform(partner) + '"></div>' +
          '<div class="mirror-inline-content"><div class="mirror-inline-meta"><b class="mirror-inline-label">' + escapeHTML(partner.label) + '</b><span>↔ MIRROR</span></div>' +
          '<code class="' + formulaClass + '">' + escapeHTML(getPrimaryFormula(partner)) + '</code>' +
          '<div class="mirror-inline-actions"><button class="mirror-copy" type="button" data-copy-mirror="' + escapeHTML(item.id) + '">Sao chép mirror</button>' +
          '<details class="mirror-inline-reference"><summary>Công thức gợi ý</summary><code' + referenceClass + '>' + escapeHTML(getPrimaryFormula(partner)) + '</code></details></div></div>' +
        '</div>';
      }).join("") + '</div>';
  }

  function getVisibleItems() {
    var query = document.getElementById("searchInput").value.trim().toLocaleLowerCase("vi");
    return getFamilyItems().filter(function (item) {
      var matchesGroup = selectedGroup === "all" || item.group === selectedGroup;
      var haystack = (item.label + " " + item.group + " " + getPrimaryFormula(item)).toLocaleLowerCase("vi");
      return matchesGroup && (!query || haystack.indexOf(query) !== -1);
    });
  }

  function renderLearn() {
    var items = getVisibleItems();
    document.getElementById("resultsCount").textContent = items.length + (items.length === 1 ? " trường hợp" : " trường hợp");
    document.getElementById("emptyState").classList.toggle("hidden", items.length > 0);
    learnGrid.classList.toggle("hidden", items.length === 0);
    var itemsById = {};
    var rendered = {};
    items.forEach(function (item) { itemsById[item.id] = item; });
    learnGrid.innerHTML = items.map(function (item) {
      if (rendered[item.id]) return "";
      var pair = learnAdjacentPairs.find(function (candidate) { return candidate.indexOf(item.id) !== -1; });
      if (pair && itemsById[pair[0]] && itemsById[pair[1]]) {
        rendered[pair[0]] = true;
        rendered[pair[1]] = true;
        return '<div class="case-pair-group" role="group" aria-label="Cặp mirror ' + escapeHTML(pair[0].replace("OLL", "OLL ").replace("PLL", "PLL ")) + ' và ' + escapeHTML(pair[1].replace("OLL", "OLL ").replace("PLL", "PLL ")) + '">' +
          renderCaseCard(itemsById[pair[0]]) + renderCaseCard(itemsById[pair[1]]) + '</div>';
      }
      rendered[item.id] = true;
      return renderCaseCard(item);
    }).join("");
    bindImageFallbacks(learnGrid);
    document.getElementById("toggleFormulas").innerHTML = (formulasVisible ? "Ẩn công thức " : "Hiện công thức ") + '<span aria-hidden="true">' + (formulasVisible ? "◉" : "◎") + '</span>';
  }

  function renderCaseCard(item) {
    var isMastered = mastered.indexOf(item.id) !== -1;
    var formulaClass = formulasVisible ? "formula" : "formula is-hidden";
    var primaryMirror = getPrimaryMirrorConfig(item);
    var mirrorNote = primaryMirror ? '<div class="formula-origin">MIRROR TỪ ' + escapeHTML(findItem(primaryMirror.from).label) + ' · CÔNG THỨC CHÍNH</div>' : "";
    return '<article class="case-card" data-case="' + escapeHTML(item.id) + '">' +
      '<div class="case-image"><img loading="lazy" src="' + escapeHTML(getCaseImage(item)) + '" alt="Hình minh họa ' + escapeHTML(item.label) + '" style="transform:' + imageTransform(item) + '"><span class="image-type">' + escapeHTML(item.family) + '</span></div>' +
      '<div class="case-body"><div class="case-meta"><span class="case-name">' + escapeHTML(item.label) + '</span><span class="group-label">' + escapeHTML(item.group) + '</span></div>' +
      mirrorNote + '<div class="' + formulaClass + '" data-formula="' + escapeHTML(item.id) + '">' + escapeHTML(getPrimaryFormula(item)) + '</div>' +
      renderInlineMirrors(item) +
      '<div class="card-actions"><button class="card-link copy-button" type="button" data-copy="' + escapeHTML(item.id) + '">Sao chép công thức ↗</button>' +
      '<button class="master-button' + (isMastered ? " done" : "") + '" type="button" data-master="' + escapeHTML(item.id) + '">' + (isMastered ? "✓ Đã thuộc" : "+ Đã thuộc") + '</button></div>' +
      '<button class="case-setup-trigger" type="button" data-case-setup="' + escapeHTML(item.id) + '"><span aria-hidden="true">↶</span> Tạo case từ khối đã giải</button></div></article>';
  }

  function showCaseSetup(item, trigger) {
    var currentPanel = trigger.closest(".case-body").querySelector(".case-setup-panel");
    if (currentPanel) {
      currentPanel.remove();
      trigger.classList.remove("active");
      trigger.innerHTML = '<span aria-hidden="true">↶</span> Tạo case từ khối đã giải';
      return;
    }
    learnGrid.querySelectorAll(".case-setup-panel").forEach(function (panel) { panel.remove(); });
    learnGrid.querySelectorAll("[data-case-setup]").forEach(function (button) {
      button.classList.remove("active");
      button.innerHTML = '<span aria-hidden="true">↶</span> Tạo case từ khối đã giải';
    });

    var setupMoves = invertAlgorithm(getPrimaryFormula(item));
    var panel = document.createElement("div");
    panel.className = "case-setup-panel";
    panel.innerHTML = '<div class="case-setup-heading"><span>SETUP TỪ KHỐI ĐÃ GIẢI</span><b>' + escapeHTML(item.label) + '</b></div>' +
      '<p class="case-setup-note">Bắt đầu với mặt vàng hướng lên và mặt trước hướng về phía bạn. Làm đủ chuỗi setup; x/y/z là xoay cả khối.</p>' +
      '<code class="case-setup-sequence">' + escapeHTML(setupMoves) + '</code>' +
      '<button class="case-setup-copy" type="button" data-copy-case-setup="' + escapeHTML(item.id) + '">Sao chép chuỗi setup ↗</button>' +
      '<div class="case-setup-net-wrap"><div class="cube-net case-setup-net" role="img" aria-label="Hình trạng thái khối sau chuỗi setup"></div><small>Trạng thái khối sau khi làm chuỗi setup</small></div>';
    trigger.closest(".case-body").appendChild(panel);
    panel.querySelector(".case-setup-net").innerHTML = createCubeNetMarkup(setupMoves.split(/\s+/));
    trigger.classList.add("active");
    trigger.innerHTML = '<span aria-hidden="true">×</span> Ẩn chuỗi setup';
  }

  function bindImageFallbacks(root) {
    root.querySelectorAll("img").forEach(function (image) {
      image.addEventListener("error", function () {
        var parent = image.parentElement;
        if (!parent || parent.querySelector(".image-fallback")) return;
        image.remove();
        var label = parent.closest(".case-card");
        var mirror = parent.closest(".mirror-inline");
        var review = parent.closest(".review-item");
        var reviewName = review ? review.querySelector("strong").textContent.split(" · ")[0] : "Rubik";
        var caseName = mirror ? mirror.querySelector(".mirror-inline-label").textContent : (label ? label.querySelector(".case-name").textContent : (review ? reviewName : (image.alt || "Rubik")));
        var fallback = document.createElement("div");
        fallback.className = "image-fallback";
        fallback.innerHTML = '<span class="fallback-cube" aria-hidden="true">▦</span><b>' + escapeHTML(caseName) + '</b><small>Hình cần kết nối internet</small>';
        parent.insertBefore(fallback, parent.firstChild);
      }, {once:true});
    });
  }

  function setFamily(family) {
    selectedFamily = family;
    selectedGroup = "all";
    document.querySelectorAll(".family-tab").forEach(function (tab) {
      var active = tab.dataset.family === family;
      tab.classList.toggle("active", active);
      tab.setAttribute("aria-selected", active ? "true" : "false");
    });
    renderGroupFilters();
    renderLearn();
    renderFlashGroupSelect();
    rebuildFlashDeck(false);
    if (session) showQuizSetup();
  }

  function setView(view) {
    if (currentView === "timer") cancelTimerArm();
    currentView = view;
    lastStudyView = view;
    document.querySelectorAll(".view-tab").forEach(function (tab) {
      var active = tab.dataset.view === view;
      tab.classList.toggle("active", active);
      tab.setAttribute("aria-selected", active ? "true" : "false");
    });
    learnView.classList.toggle("hidden", view !== "learn");
    flashcardView.classList.toggle("hidden", view !== "flashcards");
    quizView.classList.toggle("hidden", view !== "quiz");
    if (view === "quiz" && session) showQuizSetup();
  }

  function setMainMode(mode) {
    var timerMode = mode === "timer";
    var crossMode = mode === "cross";
    var zbMode = mode === "zb";
    if (currentView === "timer" && (timerRunning || pendingTime !== null) && !timerMode) {
      document.getElementById("timerStatus").textContent = "Dừng và lưu hoặc bỏ lượt hiện tại trước khi đổi khu vực.";
      return;
    }
    if (currentView === "cross" && (crossTimerRunning || pendingCrossTime !== null) && !crossMode) {
      document.getElementById("crossTimerStatus").textContent = "Dừng và lưu hoặc bỏ lượt Cross hiện tại trước khi đổi khu vực.";
      return;
    }
    document.querySelectorAll(".main-mode-tab").forEach(function (tab) {
      var active = tab.dataset.mainMode === mode;
      tab.classList.toggle("active", active);
      tab.setAttribute("aria-selected", active ? "true" : "false");
    });
    learningWorkspace.classList.toggle("hidden", timerMode || crossMode || zbMode);
    timerView.classList.toggle("hidden", !timerMode);
    crossPracticeView.classList.toggle("hidden", !crossMode);
    zbModeView.classList.toggle("hidden", !zbMode);
    if (timerMode) {
      if (currentView === "cross") cancelCrossTimerArm();
      currentView = "timer";
    } else if (crossMode) {
      if (currentView === "timer") cancelTimerArm();
      currentView = "cross";
    } else if (zbMode) {
      if (currentView === "timer") cancelTimerArm();
      if (currentView === "cross") cancelCrossTimerArm();
      currentView = "zb";
    } else {
      if (currentView === "timer") cancelTimerArm();
      if (currentView === "cross") cancelCrossTimerArm();
      setView(lastStudyView);
    }
  }

  function showQuizSetup() {
    session = null;
    quizSetup.classList.remove("hidden");
    quizRun.classList.add("hidden");
    quizSummary.classList.add("hidden");
  }

  function findItem(id) {
    return allItems.find(function (item) { return item.id === id; });
  }

  function toggleMastered(id) {
    if (mastered.indexOf(id) === -1) mastered.push(id);
    else mastered = mastered.filter(function (itemId) { return itemId !== id; });
    writeStore("cubeRecallMasteredV2", mastered);
    updatePersonalStats();
    renderLearn();
    renderFlashcard();
  }

  function copyText(text) {
    if (navigator.clipboard && window.isSecureContext) {
      navigator.clipboard.writeText(text).catch(function () { fallbackCopy(text); });
      return;
    }
    fallbackCopy(text);
  }

  function fallbackCopy(text) {
    var area = document.createElement("textarea");
    area.value = text;
    area.style.position = "fixed";
    area.style.opacity = "0";
    document.body.appendChild(area);
    area.select();
    try { document.execCommand("copy"); } catch (error) {}
    area.remove();
  }

  function startQuiz() {
    var pool = getFamilyItems();
    var amount = questionCount === "all" ? pool.length : Math.min(Number(questionCount), pool.length);
    var questions = shuffle(pool).slice(0, amount);
    session = {questions: questions, index: 0, correct: 0, results: [], answered: false, options: []};
    quizSetup.classList.add("hidden");
    quizSummary.classList.add("hidden");
    quizRun.classList.remove("hidden");
    renderQuestion();
  }

  function buildOptions(question) {
    var candidates;
    if (quizKind === "formula") {
      candidates = allItems.filter(function (item) {
        return item.family === question.family && item.id !== question.id && getPrimaryFormula(item) !== getPrimaryFormula(question);
      });
    } else {
      candidates = allItems.filter(function (item) {
        return item.family === question.family && item.id !== question.id;
      });
    }
    var distractors = [];
    shuffle(candidates).some(function (candidate) {
      var display = quizKind === "formula" ? getPrimaryFormula(candidate) : candidate.label;
      var repeated = distractors.some(function (picked) { return picked.display === display; });
      if (!repeated) distractors.push({display: display, item: candidate});
      return distractors.length === 3;
    });
    var correctDisplay = quizKind === "formula" ? getPrimaryFormula(question) : question.label;
    var options = distractors.concat([{display: correctDisplay, item: question, correct: true}]);
    options.forEach(function (option) { option.correct = option.item.id === question.id; });
    return shuffle(options);
  }

  function renderQuestion() {
    if (!session) return;
    var question = session.questions[session.index];
    session.answered = false;
    session.options = buildOptions(question);
    document.getElementById("questionPosition").textContent = "Câu " + (session.index + 1) + " / " + session.questions.length;
    document.getElementById("liveScore").textContent = session.correct;
    document.getElementById("progressFill").style.width = (session.index / session.questions.length * 100) + "%";
    document.getElementById("questionFamily").textContent = question.family;
    document.getElementById("questionGroup").textContent = question.group;
    document.getElementById("questionPrompt").textContent = quizKind === "formula" ? "Công thức nào giải đúng trường hợp này?" : "Đây là trường hợp nào?";
    var image = document.getElementById("questionImage");
    var imageWrap = image.parentElement;
    var oldFallback = imageWrap.querySelector(".quiz-image-fallback");
    if (oldFallback) oldFallback.remove();
    image.style.display = "";
    image.src = getCaseImage(question);
    image.style.transform = imageTransform(question);
    image.alt = "Hình minh họa trường hợp " + question.label;
    image.classList.remove("image-failed");
    image.onerror = function () {
      image.style.display = "none";
      image.alt = "Không tải được hình minh họa " + question.label + ". Hãy kiểm tra kết nối internet.";
      var fallback = document.createElement("div");
      fallback.className = "quiz-image-fallback";
      fallback.innerHTML = '<span aria-hidden="true">▦</span><b>' + escapeHTML(question.label) + '</b><small>Hình cần kết nối internet</small>';
      imageWrap.insertBefore(fallback, imageWrap.firstChild);
    };
    document.getElementById("answerFeedback").className = "answer-feedback hidden";
    document.getElementById("answerFeedback").textContent = "";
    document.getElementById("nextQuestion").classList.add("hidden");
    document.getElementById("answerStatus").textContent = "Chọn đáp án bạn cho là đúng.";
    document.getElementById("progressFill").style.width = (session.index / session.questions.length * 100) + "%";
    document.getElementById("answerGrid").innerHTML = session.options.map(function (option, index) {
      var display = option.display;
      return '<button class="answer-option' + (quizKind === "name" ? " kind-name" : "") + '" type="button" data-option="' + index + '">' +
        '<span class="answer-key">' + (index + 1) + '</span><span class="answer-text">' + escapeHTML(display) + '</span></button>';
    }).join("");
  }

  function selectAnswer(index) {
    if (!session || session.answered) return;
    var question = session.questions[session.index];
    var selected = session.options[index];
    session.answered = true;
    var isCorrect = !!selected.correct;
    if (isCorrect) session.correct += 1;
    session.results.push({question: question, selected: selected, correct: isCorrect});

    var buttons = Array.from(document.querySelectorAll("#answerGrid .answer-option"));
    buttons.forEach(function (button, buttonIndex) {
      var option = session.options[buttonIndex];
      button.disabled = true;
      if (option.correct) button.classList.add("correct");
      else if (buttonIndex === index) button.classList.add("incorrect");
    });

    var feedback = document.getElementById("answerFeedback");
    feedback.classList.remove("hidden");
    feedback.classList.toggle("wrong", !isCorrect);
    if (isCorrect) {
      feedback.innerHTML = "Chính xác — <strong>" + escapeHTML(question.label) + "</strong>. Bạn đã ghi nhớ đúng công thức.";
      document.getElementById("answerStatus").textContent = "Tốt lắm. Giữ nhịp nhé.";
    } else {
      feedback.innerHTML = "Chưa chính xác. Đáp án đúng là <strong>" + escapeHTML(question.label) + "</strong>: " + escapeHTML(getPrimaryFormula(question));
      document.getElementById("answerStatus").textContent = "Ghi nhớ đáp án rồi chuyển sang câu tiếp theo.";
    }
    document.getElementById("liveScore").textContent = session.correct;
    document.getElementById("progressFill").style.width = ((session.index + 1) / session.questions.length * 100) + "%";
    document.getElementById("nextQuestion").classList.remove("hidden");
  }

  function nextQuestion() {
    if (!session || !session.answered) return;
    if (session.index + 1 >= session.questions.length) {
      finishQuiz();
      return;
    }
    session.index += 1;
    renderQuestion();
  }

  function finishQuiz() {
    if (!session) return;
    var total = session.questions.length;
    var percent = Math.round(session.correct / total * 100);
    if (!bestRecord || percent > bestRecord.percent || (percent === bestRecord.percent && total > bestRecord.total)) {
      bestRecord = {percent: percent, total: total, correct: session.correct};
      writeStore("cubeRecallBest", bestRecord);
    }
    updatePersonalStats();
    var wrong = session.results.filter(function (result) { return !result.correct; });
    var title = percent === 100 ? "Hoàn hảo!" : percent >= 80 ? "Rất tốt!" : percent >= 50 ? "Đang tiến bộ!" : "Luyện thêm một lượt nhé.";
    var html = '<div class="summary-icon">' + (percent >= 80 ? "✳" : "↻") + '</div>' +
      '<div class="summary-eyebrow">LƯỢT LUYỆN ĐÃ HOÀN TẤT</div><h3>' + title + '</h3>' +
      '<p class="summary-subtitle">Bạn vừa hoàn thành ' + total + ' câu ' + (selectedFamily === "all" ? "OLL và PLL" : selectedFamily) + '.</p>' +
      '<div class="summary-score"><strong>' + percent + '%</strong><span>ĐIỂM SỐ</span></div>' +
      '<div class="summary-stats"><div class="summary-stat"><b>' + session.correct + '</b><span>Câu đúng</span></div><div class="summary-stat"><b>' + wrong.length + '</b><span>Câu cần ôn</span></div><div class="summary-stat"><b>' + total + '</b><span>Tổng câu</span></div></div>' +
      '<div class="summary-actions"><button class="button button-primary button-small" id="retryQuiz" type="button">Làm lượt mới <span aria-hidden="true">↻</span></button><button class="button button-quiet button-small" id="backToLearn" type="button">Về bộ công thức</button></div>';
    if (wrong.length) {
      html += '<div class="review-list"><h4>CÂU TRẢ LỜI CHƯA ĐÚNG · ÔN LẠI</h4>' + wrong.map(function (result) {
        return '<div class="review-item"><img loading="lazy" src="' + escapeHTML(getCaseImage(result.question)) + '" alt="" style="transform:' + imageTransform(result.question) + '">' +
          '<div><strong>' + escapeHTML(result.question.label) + ' · ' + escapeHTML(result.question.group) + '</strong><p>' + escapeHTML(getPrimaryFormula(result.question)) + '</p></div></div>';
      }).join("") + '</div>';
    }
    quizSummary.innerHTML = html;
    quizRun.classList.add("hidden");
    quizSummary.classList.remove("hidden");
    bindImageFallbacks(quizSummary);
    document.getElementById("retryQuiz").addEventListener("click", startQuiz);
    document.getElementById("backToLearn").addEventListener("click", function () {
      setMainMode("learn");
      setView("learn");
    });
  }

  document.querySelectorAll(".family-tab").forEach(function (tab) {
    tab.addEventListener("click", function () { setFamily(tab.dataset.family); });
  });
  document.querySelectorAll(".view-tab").forEach(function (tab) {
    tab.addEventListener("click", function () { setView(tab.dataset.view); });
  });
  document.querySelectorAll(".main-mode-tab").forEach(function (tab) {
    tab.addEventListener("click", function () { setMainMode(tab.dataset.mainMode); });
  });
  document.querySelectorAll(".quiz-kind").forEach(function (button) {
    button.addEventListener("click", function () {
      quizKind = button.dataset.quizKind;
      document.querySelectorAll(".quiz-kind").forEach(function (other) { other.classList.toggle("selected", other === button); });
    });
  });
  document.querySelectorAll(".count-options button").forEach(function (button) {
    button.addEventListener("click", function () {
      questionCount = button.dataset.count === "all" ? "all" : Number(button.dataset.count);
      document.querySelectorAll(".count-options button").forEach(function (other) { other.classList.toggle("selected", other === button); });
    });
  });

  groupFilters.addEventListener("change", function (event) {
    if (event.target.id === "groupSelect") {
      selectedGroup = event.target.value;
      renderLearn();
      return;
    }
    if (event.target.id !== "caseJumpSelect" || !event.target.value) return;
    var caseId = event.target.value;
    selectedGroup = "all";
    document.getElementById("searchInput").value = "";
    renderGroupFilters();
    renderLearn();
    var card = learnGrid.querySelector('[data-case="' + caseId + '"]');
    if (card) {
      card.scrollIntoView({behavior:"smooth", block:"center"});
      card.classList.add("case-jump-highlight");
      window.setTimeout(function () { card.classList.remove("case-jump-highlight"); }, 1800);
    }
  });

  document.getElementById("flashGroupSelect").addEventListener("change", function (event) {
    flashGroup = event.target.value;
    rebuildFlashDeck(false);
  });
  document.getElementById("shuffleFlashcards").addEventListener("click", function () {
    rebuildFlashDeck(true);
  });
  document.getElementById("flashCard").addEventListener("click", flipFlashcard);
  document.getElementById("flashReveal").addEventListener("click", flipFlashcard);
  document.getElementById("flashPrevious").addEventListener("click", function () { moveFlashcard(-1); });
  document.getElementById("flashNext").addEventListener("click", function () { moveFlashcard(1); });
  document.getElementById("flashMarkMastered").addEventListener("click", function () {
    if (flashDeck.length) toggleMastered(flashDeck[flashIndex].id);
  });
  document.getElementById("newScramble").addEventListener("click", function () {
    newScramble();
    this.blur();
  });
  document.getElementById("crossNewScramble").addEventListener("click", function () {
    newCrossScramble();
    this.blur();
  });
  document.getElementById("crossCopyScramble").addEventListener("click", function () {
    copyText(crossScrambleMoves.join(" "));
    var button = this;
    button.textContent = "Đã sao chép ✓";
    button.blur();
    window.setTimeout(function () { if (document.body.contains(button)) button.textContent = "Sao chép"; }, 1200);
  });
  document.getElementById("crossColorSelect").addEventListener("change", function () {
    resetCrossGuidance();
    updateCrossTimerMode();
  });
  document.getElementById("toggleCrossGuide").addEventListener("click", function () {
    setCrossGuideExpanded(!crossExpanded);
    this.blur();
  });
  document.getElementById("crossTimerStart").addEventListener("click", function () {
    if (crossTimerRunning) stopCrossTimer();
    else startCrossTimer();
  });
  document.getElementById("savePendingCrossTime").addEventListener("click", savePendingCrossTime);
  document.getElementById("discardPendingCrossTime").addEventListener("click", discardPendingCrossTime);
  document.getElementById("clearCrossHistory").addEventListener("click", clearCrossTimerHistory);
  document.getElementById("saveScramble").addEventListener("click", function () {
    saveCurrentScramble(this);
    this.blur();
  });
  document.getElementById("savedScrambleList").addEventListener("click", function (event) {
    var loadButton = event.target.closest("[data-load-scramble]");
    if (loadButton) {
      if (timerRunning || pendingTime !== null) return;
      var loadIndex = Number(loadButton.dataset.loadScramble);
      if (!isFinite(loadIndex) || !savedScrambles[loadIndex]) return;
      scrambleMoves = savedScrambles[loadIndex].trim().split(/\s+/);
      displayScramble();
      document.getElementById("timerStatus").textContent = "Đã nạp scramble đã lưu.";
      loadButton.blur();
      return;
    }
    var deleteButton = event.target.closest("[data-delete-scramble]");
    if (deleteButton) {
      var deleteIndex = Number(deleteButton.dataset.deleteScramble);
      if (!isFinite(deleteIndex) || !savedScrambles[deleteIndex]) return;
      savedScrambles.splice(deleteIndex, 1);
      writeStore("cubeRecallSavedScramblesV1", savedScrambles);
      renderSavedScrambles();
    }
  });
  document.getElementById("clearTimerHistory").addEventListener("click", clearTimerHistory);
  document.getElementById("showAllTimerHistory").addEventListener("click", function () {
    renderAllTimerHistory();
    document.getElementById("timerHistoryDialog").showModal();
  });
  document.getElementById("closeTimerHistory").addEventListener("click", function () {
    document.getElementById("timerHistoryDialog").close();
  });
  document.getElementById("copyScramble").addEventListener("click", function () {
    copyText(scrambleMoves.join(" "));
    var button = this;
    var originalText = button.textContent;
    button.textContent = "Đã sao chép ✓";
    button.blur();
    window.setTimeout(function () { if (document.body.contains(button)) button.textContent = originalText; }, 1200);
  });
  document.getElementById("timerStart").addEventListener("click", function () {
    if (timerRunning) stopTimer();
    else startTimer();
  });
  document.getElementById("savePendingSolve").addEventListener("click", savePendingSolve);
  document.getElementById("discardPendingSolve").addEventListener("click", discardPendingSolve);
  document.getElementById("searchInput").addEventListener("input", renderLearn);
  document.getElementById("clearSearch").addEventListener("click", function () {
    document.getElementById("searchInput").value = "";
    renderLearn();
  });
  document.getElementById("toggleFormulas").addEventListener("click", function () {
    formulasVisible = !formulasVisible;
    renderLearn();
  });

  learnGrid.addEventListener("click", function (event) {
    var setupButton = event.target.closest("[data-case-setup]");
    if (setupButton) {
      var setupItem = findItem(setupButton.dataset.caseSetup);
      if (setupItem) showCaseSetup(setupItem, setupButton);
      return;
    }
    var copySetupButton = event.target.closest("[data-copy-case-setup]");
    if (copySetupButton) {
      var setupSource = findItem(copySetupButton.dataset.copyCaseSetup);
      if (!setupSource) return;
      copyText(invertAlgorithm(getPrimaryFormula(setupSource)));
      copySetupButton.textContent = "Đã sao chép ✓";
      window.setTimeout(function () {
        if (document.body.contains(copySetupButton)) copySetupButton.textContent = "Sao chép chuỗi setup ↗";
      }, 1200);
      return;
    }
    var mirrorCopyButton = event.target.closest("[data-copy-mirror]");
    if (mirrorCopyButton) {
      var mirrorSource = findItem(mirrorCopyButton.dataset.copyMirror);
      if (!mirrorSource) return;
      copyText(mirrorAlgorithm(getPrimaryFormula(mirrorSource)));
      var mirrorOriginalText = mirrorCopyButton.textContent;
      mirrorCopyButton.textContent = "Đã sao chép ✓";
      window.setTimeout(function () {
        if (document.body.contains(mirrorCopyButton)) mirrorCopyButton.textContent = mirrorOriginalText;
      }, 1200);
      return;
    }
    var masterButton = event.target.closest("[data-master]");
    if (masterButton) {
      toggleMastered(masterButton.dataset.master);
      return;
    }
    var copyButton = event.target.closest("[data-copy]");
    if (copyButton) {
      var item = findItem(copyButton.dataset.copy);
      if (!item) return;
      copyText(getPrimaryFormula(item));
      var originalText = copyButton.textContent;
      copyButton.textContent = "Đã sao chép ✓";
      window.setTimeout(function () {
        if (document.body.contains(copyButton)) copyButton.textContent = originalText;
      }, 1200);
    }
  });

  document.getElementById("startQuiz").addEventListener("click", startQuiz);
  document.getElementById("quitQuiz").addEventListener("click", showQuizSetup);
  document.getElementById("nextQuestion").addEventListener("click", nextQuestion);
  document.getElementById("answerGrid").addEventListener("click", function (event) {
    var button = event.target.closest("[data-option]");
    if (button) selectAnswer(Number(button.dataset.option));
  });

  document.getElementById("heroStart").addEventListener("click", function () {
    setMainMode("learn");
    setView("quiz");
    document.getElementById("practice").scrollIntoView({behavior:"smooth", block:"start"});
  });
  document.getElementById("heroLearn").addEventListener("click", function () {
    setMainMode("learn");
    setView("learn");
    document.getElementById("practice").scrollIntoView({behavior:"smooth", block:"start"});
  });

  document.addEventListener("keydown", function (event) {
    if (event.key === "/" && currentView === "learn" && document.activeElement.tagName !== "INPUT") {
      event.preventDefault();
      document.getElementById("searchInput").focus();
    }
    if (currentView === "cross" && event.code === "Space") {
      var crossActiveTag = document.activeElement.tagName;
      if (["INPUT","SELECT","TEXTAREA","A"].indexOf(crossActiveTag) !== -1 || (crossActiveTag === "BUTTON" && document.activeElement.id !== "crossTimerStart")) return;
      event.preventDefault();
      if (crossTimerRunning) {
        if (!event.repeat) stopCrossTimer();
        return;
      }
      if (pendingCrossTime !== null || timerRunning || pendingTime !== null) return;
      if (event.repeat || crossTimerKeyHeld) return;
      crossTimerKeyHeld = true;
      crossTimerArmed = false;
      updateCrossTimerMode();
      crossTimerArmTimeout = window.setTimeout(function () {
        if (!crossTimerKeyHeld || crossTimerRunning) return;
        crossTimerArmed = true;
        updateCrossTimerMode();
        document.getElementById("crossTimerStatus").textContent = "Đã sẵn sàng · thả Space để bắt đầu Cross.";
      }, 300);
      return;
    }
    if (currentView === "timer" && event.code === "Space") {
      var activeTag = document.activeElement.tagName;
      var focusedTimerTab = activeTag === "BUTTON" && document.activeElement.dataset.mainMode === "timer";
      if (["INPUT","SELECT","TEXTAREA","A"].indexOf(activeTag) !== -1 || (activeTag === "BUTTON" && !focusedTimerTab)) return;
      event.preventDefault();
      if (timerRunning) {
        if (!event.repeat) stopTimer();
        return;
      }
      if (pendingTime !== null) return;
      if (event.repeat || timerKeyHeld) return;
      timerKeyHeld = true;
      timerArmed = false;
      updateTimerMode();
      timerArmTimeout = window.setTimeout(function () {
        if (!timerKeyHeld || timerRunning) return;
        timerArmed = true;
        updateTimerMode();
        document.getElementById("timerStatus").textContent = "Đã sẵn sàng · thả Space để bắt đầu.";
      }, 300);
      return;
    }
    if (currentView === "flashcards") {
      var targetTag = document.activeElement.tagName;
      if (targetTag !== "INPUT" && targetTag !== "SELECT" && event.key === "ArrowLeft") {
        event.preventDefault();
        moveFlashcard(-1);
      } else if (targetTag !== "INPUT" && targetTag !== "SELECT" && event.key === "ArrowRight") {
        event.preventDefault();
        moveFlashcard(1);
      } else if (document.activeElement.id === "flashCard" && (event.code === "Space" || event.key === "Enter")) {
        event.preventDefault();
        flipFlashcard();
      }
      return;
    }
    if (currentView !== "quiz" || !session) return;
    if (!session.answered && /^[1-4]$/.test(event.key)) selectAnswer(Number(event.key) - 1);
    else if (session.answered && (event.key === "Enter" || event.key === "ArrowRight")) nextQuestion();
  });

  document.addEventListener("keyup", function (event) {
    if (event.code !== "Space") return;
    if (crossTimerKeyHeld) {
      event.preventDefault();
      var shouldStartCross = crossTimerArmed && currentView === "cross" && !crossTimerRunning;
      cancelCrossTimerArm();
      if (shouldStartCross) startCrossTimer();
      else if (currentView === "cross" && !crossTimerRunning) document.getElementById("crossTimerStatus").textContent = "Giữ Space lâu hơn một chút, hoặc bấm nút để bắt đầu.";
      return;
    }
    if (!timerKeyHeld) return;
    event.preventDefault();
    var shouldStart = timerArmed && currentView === "timer" && !timerRunning;
    cancelTimerArm();
    if (shouldStart) startTimer();
    else if (currentView === "timer" && !timerRunning) document.getElementById("timerStatus").textContent = "Giữ Space lâu hơn một chút, hoặc bấm nút để bắt đầu.";
  });

  var ZB_SETS = window.ZB_DATA || {zbll:[],zbls:[]};
  var ZB_FAMILIES = {U:"U",L:"L",T:"T",Pi:"Pi",S:"S",AS:"Anti-Sune",H:"H"};
  var zbSet = "zbll";
  var zbView = "learn";
  var zbGroup = "all";
  var zbFormulaVisible = true;
  var zbShown = 36;
  var zbFlashDeck = [];
  var zbFlashIndex = 0;
  var zbFlashFlipped = false;
  var zbQuiz = null;
  var zbFullRound = null;
  var zbMastered = readStore("cubeRecallZbMasteredV1", {zbll:[],zbls:[]});
  if (!zbMastered || !Array.isArray(zbMastered.zbll) || !Array.isArray(zbMastered.zbls)) zbMastered = {zbll:[],zbls:[]};

  function zbItemsForSet(set) {
    return (set === "zbls" ? ZB_SETS.zbls : ZB_SETS.zbll).slice();
  }

  function zbSetTitle(set) {
    return set === "zbls" ? "ZBLS" : "ZBLL";
  }

  function zbFamilyLabel(item, set) {
    return set === "zbls" ? "Cặp F2L cuối · nhóm " + item.f2l : (ZB_FAMILIES[item.oll] || item.oll) + " · COLL " + item.coll;
  }

  function zbCaseLabel(item, set) {
    return set === "zbls" ? "ZBLS · F2L " + item.f2l + " · case " + item.index : "ZBLL · " + item.id;
  }

  function zbCaseGroup(item, set) {
    return set === "zbls" ? String(item.f2l) : item.oll;
  }

  function zbIsMastered(item, set) {
    return zbMastered[set].indexOf(item.id) !== -1;
  }

  function zbToggleMaster(item, set) {
    var index = zbMastered[set].indexOf(item.id);
    if (index === -1) zbMastered[set].push(item.id);
    else zbMastered[set].splice(index, 1);
    writeStore("cubeRecallZbMasteredV1", zbMastered);
    renderZbProgress();
    renderZbLearn();
    if (zbView === "flashcards") renderZbFlashcard();
  }

  function renderZbProgress() {
    if (zbSet === "full") return;
    var items = zbItemsForSet(zbSet);
    var count = zbMastered[zbSet].length;
    document.getElementById("zbProgressLabel").textContent = "Đã thuộc · " + zbSetTitle(zbSet);
    document.getElementById("zbProgressCount").textContent = count + " / " + items.length;
    document.getElementById("zbProgressFill").style.width = (items.length ? Math.min(100, count / items.length * 100) : 0) + "%";
  }

  function cloneZbStickers(stickers) {
    return stickers.map(function (sticker) {
      return {position:sticker.position.slice(),normal:sticker.normal.slice(),color:sticker.color};
    });
  }

  function zbCenterSignature(stickers) {
    return ["U","L","F","R","B","D"].map(function (face) {
      var normal = FACE_NORMALS[face];
      var center = stickers.find(function (sticker) {
        return sticker.position[0] === 0 && sticker.position[1] === 0 && sticker.position[2] === 0 && sticker.normal[0] === normal[0] && sticker.normal[1] === normal[1] && sticker.normal[2] === normal[2];
      });
      return center ? center.color : "?";
    }).join("|");
  }

  function normalizeZbOrientation(stickers) {
    var target = createSolvedStickers();
    applyScrambleMove(target, "z2");
    var targetSignature = zbCenterSignature(target);
    var queue = [stickers];
    var seen = {};
    while (queue.length) {
      var state = queue.shift();
      var signature = zbCenterSignature(state);
      if (signature === targetSignature) return state;
      if (seen[signature]) continue;
      seen[signature] = true;
      ["x","x'","y","y'"].forEach(function (rotation) {
        var next = cloneZbStickers(state);
        applyScrambleMove(next, rotation);
        var nextSignature = zbCenterSignature(next);
        if (!seen[nextSignature]) queue.push(next);
      });
    }
    return stickers;
  }

  function zbStateFromSetup(setup) {
    var stickers = createSolvedStickers();
    applyScrambleMove(stickers, "z2");
    var moves = String(setup || "").match(/[URFDLBMESxyzurfdlb](?:w)?(?:2)?'?/g) || [];
    moves.forEach(function (move) { applyScrambleMove(stickers, move); });
    return normalizeZbOrientation(stickers);
  }

  function zbStickerMarkup(color) {
    return '<span class="zb-sticker" style="--sticker-color:' + color + '"></span>';
  }

  function zbDiagramMarkupFromState(stickers, set) {
    if (set === "zbll") {
      var top = getScrambledFace(stickers, "U");
      var sideFaces = ["F","R","B","L"];
      return '<div class="zb-case-diagram zbll-diagram"><div class="zb-diagram-top" data-face="U">' + top.map(zbStickerMarkup).join("") + '</div><div class="zb-side-strip">' + sideFaces.map(function (face) {
        return '<div class="zb-side-row" data-face="' + face + '">' + getScrambledFace(stickers, face).slice(0,3).map(zbStickerMarkup).join("") + '</div>';
      }).join("") + '</div><div class="zb-diagram-caption">U · hàng trên F / R / B / L</div></div>';
    }
    return '<div class="zb-case-diagram zb-net-diagram">' + ["U","L","F","R","B","D"].map(function (face) {
      return '<div class="zb-net-face" data-face="' + face + '">' + getScrambledFace(stickers, face).map(zbStickerMarkup).join("") + '</div>';
    }).join("") + '</div>';
  }

  function zbDiagramMarkup(item, set) {
    var setup = invertAlgorithm(item.algs[0]);
    return zbDiagramMarkupFromState(zbStateFromSetup(setup), set);
  }

  function renderZbFilters() {
    var select = document.getElementById("zbGroupFilter");
    var groups = [];
    if (zbSet === "zbll") {
      ["U","L","T","Pi","S","AS","H"].forEach(function (key) {
        if (ZB_SETS.zbll.some(function (item) { return item.oll === key; })) groups.push({value:key,label:(ZB_FAMILIES[key] || key) + " · " + ZB_SETS.zbll.filter(function (item) { return item.oll === key; }).length});
      });
      document.getElementById("zbFilterLabel").textContent = "NHÓM ZBLL";
      document.getElementById("zbImageHelp").textContent = "Hình gồm mặt U và hàng trên của bốn mặt bên để phân biệt cả hướng lẫn vị trí các mảnh.";
    } else {
      var lastSlotGroups = Array.from(new Set(ZB_SETS.zbls.map(function (item) { return item.f2l; }))).sort(function (a,b) { return a-b; });
      lastSlotGroups.forEach(function (key) { groups.push({value:String(key),label:"F2L case " + String(key).padStart(2,"0")}); });
      document.getElementById("zbFilterLabel").textContent = "CASE F2L CUỐI";
      document.getElementById("zbImageHelp").textContent = "Lưới sáu mặt cho thấy cặp F2L cuối cùng và hướng các cạnh tầng trên.";
    }
    select.innerHTML = '<option value="all">Tất cả nhóm (' + zbItemsForSet(zbSet).length + ')</option>' + groups.map(function (group) {
      return '<option value="' + escapeHTML(group.value) + '">' + escapeHTML(group.label) + '</option>';
    }).join("");
    select.value = "all";
    zbGroup = "all";
  }

  function getFilteredZbItems() {
    var query = document.getElementById("zbSearch").value.trim().toLowerCase();
    return zbItemsForSet(zbSet).filter(function (item) {
      if (zbGroup !== "all" && zbCaseGroup(item, zbSet) !== zbGroup) return false;
      if (!query) return true;
      return [zbCaseLabel(item, zbSet),zbFamilyLabel(item, zbSet),item.id].concat(item.algs).join(" ").toLowerCase().indexOf(query) !== -1;
    });
  }

  function renderZbCard(item) {
    var set = zbSet;
    var algs = Array.isArray(item.algs) ? item.algs : [];
    var label = zbCaseLabel(item, set);
    var hiddenClass = zbFormulaVisible ? "" : " is-masked";
    var mastered = zbIsMastered(item, set);
    var alternatives = algs.slice(1).map(function (alg, index) {
      return '<div class="zb-alt-alg"><span>Phương án ' + (index + 2) + '</span><code class="' + (zbFormulaVisible ? "" : "is-masked") + '">' + escapeHTML(alg) + '</code><button class="text-button" type="button" data-zb-copy="' + escapeHTML(alg) + '">Sao chép</button></div>';
    }).join("");
    return '<article class="zb-case-card"><div class="zb-card-visual">' + zbDiagramMarkup(item, set) + '<span class="zb-case-badge">' + (set === "zbll" ? escapeHTML(item.oll) : "ZBLS") + '</span></div><div class="zb-card-body"><div class="zb-card-title"><div><b>' + escapeHTML(label) + '</b><small>' + escapeHTML(zbFamilyLabel(item, set)) + '</small></div><button class="zb-master-button' + (mastered ? ' is-mastered' : '') + '" type="button" data-zb-master="' + escapeHTML(item.id) + '" aria-label="' + (mastered ? 'Bỏ đánh dấu đã thuộc' : 'Đánh dấu đã thuộc') + '">' + (mastered ? '✓ Đã thuộc' : '+ Đã thuộc') + '</button></div><code class="zb-card-alg' + hiddenClass + '">' + escapeHTML(algs[0] || "Chưa có công thức") + '</code><div class="zb-card-actions"><button class="text-button" type="button" data-zb-copy="' + escapeHTML(algs[0] || "") + '">Sao chép công thức</button>' + (alternatives ? '<details class="zb-alternatives"><summary>' + (algs.length - 1) + ' cách khác</summary>' + alternatives + '</details>' : '') + '</div><details class="zb-setup-details"><summary>Setup case trên cube thật</summary><code>' + escapeHTML(invertAlgorithm(algs[0] || "")) + '</code><button class="text-button" type="button" data-zb-copy="' + escapeHTML(invertAlgorithm(algs[0] || "")) + '">Sao chép setup</button></details></div></article>';
  }

  function renderZbLearn() {
    if (zbSet === "full" || !document.getElementById("zbCaseGrid")) return;
    var list = getFilteredZbItems();
    var shown = list.slice(0, zbShown);
    document.getElementById("zbResults").textContent = list.length + " / " + zbItemsForSet(zbSet).length + " case";
    document.getElementById("zbCaseGrid").innerHTML = shown.map(renderZbCard).join("");
    document.getElementById("zbEmpty").classList.toggle("hidden", !!list.length);
    var loadMore = document.getElementById("zbLoadMore");
    loadMore.classList.toggle("hidden", list.length <= shown.length);
    loadMore.textContent = "Tải thêm " + Math.min(36, list.length - shown.length) + " case";
    document.getElementById("zbToggleFormulas").textContent = zbFormulaVisible ? "Ẩn công thức" : "Hiện công thức";
    renderZbProgress();
  }

  function setZbSet(set) {
    zbSet = set;
    document.querySelectorAll("[data-zb-set]").forEach(function (tab) {
      var active = tab.dataset.zbSet === set;
      tab.classList.toggle("active", active);
      tab.setAttribute("aria-selected", active ? "true" : "false");
    });
    var full = set === "full";
    document.getElementById("zbStudyWorkspace").classList.toggle("hidden", full);
    document.getElementById("zbFullPanel").classList.toggle("hidden", !full);
    if (full) {
      renderZbProgress();
      createZbFullRound();
      return;
    }
    zbShown = 36;
    document.getElementById("zbSearch").value = "";
    renderZbFilters();
    setZbView("learn");
    renderZbLearn();
    rebuildZbFlashDeck(false);
    showZbQuizSetup();
  }

  function setZbView(view) {
    zbView = view;
    document.querySelectorAll("[data-zb-view]").forEach(function (tab) {
      var active = tab.dataset.zbView === view;
      tab.classList.toggle("active", active);
      tab.setAttribute("aria-selected", active ? "true" : "false");
    });
    document.getElementById("zbLearnPanel").classList.toggle("hidden", view !== "learn");
    document.getElementById("zbFlashPanel").classList.toggle("hidden", view !== "flashcards");
    document.getElementById("zbQuizPanel").classList.toggle("hidden", view !== "quiz");
    if (view === "flashcards" && !zbFlashDeck.length) rebuildZbFlashDeck(false);
    if (view === "quiz" && !zbQuiz) showZbQuizSetup();
  }

  function rebuildZbFlashDeck(randomize) {
    zbFlashDeck = getFilteredZbItems();
    if (randomize) zbFlashDeck = shuffle(zbFlashDeck);
    zbFlashIndex = 0;
    zbFlashFlipped = false;
    renderZbFlashcard();
  }

  function renderZbFlashcard() {
    var card = document.getElementById("zbFlashCard");
    if (!card || !zbFlashDeck.length || zbSet === "full") return;
    var item = zbFlashDeck[zbFlashIndex];
    var set = zbSet;
    card.classList.toggle("is-flipped", zbFlashFlipped);
    card.setAttribute("aria-pressed", zbFlashFlipped ? "true" : "false");
    document.getElementById("zbFlashSetLabel").textContent = zbSetTitle(set) + " · HÌNH CASE";
    document.getElementById("zbFlashDiagram").innerHTML = zbDiagramMarkup(item, set);
    document.getElementById("zbFlashCaseLabel").textContent = zbCaseLabel(item, set);
    document.getElementById("zbFlashGroupLabel").textContent = zbFamilyLabel(item, set);
    document.getElementById("zbFlashFormula").textContent = item.algs.join("\n\n");
    document.getElementById("zbFlashPosition").textContent = String(zbFlashIndex + 1).padStart(2,"0") + " / " + zbFlashDeck.length;
    document.getElementById("zbFlashRemaining").textContent = zbFlashDeck.length + " thẻ";
    document.getElementById("zbFlashProgressFill").style.width = ((zbFlashIndex + 1) / zbFlashDeck.length * 100) + "%";
    document.getElementById("zbFlashMaster").textContent = zbIsMastered(item, set) ? "✓ Đã thuộc" : "+ Đã thuộc";
  }

  function moveZbFlashcard(delta) {
    if (!zbFlashDeck.length) return;
    zbFlashIndex = (zbFlashIndex + delta + zbFlashDeck.length) % zbFlashDeck.length;
    zbFlashFlipped = false;
    renderZbFlashcard();
  }

  function showZbQuizSetup() {
    zbQuiz = null;
    document.getElementById("zbQuizSetup").classList.remove("hidden");
    document.getElementById("zbQuizRun").classList.add("hidden");
    document.getElementById("zbQuizSummary").classList.add("hidden");
  }

  function startZbQuiz() {
    var pool = shuffle(getFilteredZbItems());
    if (!pool.length) return;
    var countValue = document.getElementById("zbQuizCount").value;
    var count = countValue === "all" ? pool.length : Math.min(Number(countValue) || 20, pool.length);
    zbQuiz = {items:pool.slice(0,count),index:0,score:0,answered:false,kind:document.getElementById("zbQuizKind").value,wrong:[]};
    document.getElementById("zbQuizSetup").classList.add("hidden");
    document.getElementById("zbQuizSummary").classList.add("hidden");
    document.getElementById("zbQuizRun").classList.remove("hidden");
    renderZbQuizQuestion();
  }

  function renderZbQuizQuestion() {
    if (!zbQuiz) return;
    var item = zbQuiz.items[zbQuiz.index];
    var set = zbSet;
    document.getElementById("zbQuizPosition").textContent = "Câu " + (zbQuiz.index + 1) + " / " + zbQuiz.items.length;
    document.getElementById("zbQuizScore").textContent = zbQuiz.score;
    document.getElementById("zbQuizMeter").style.width = (zbQuiz.index / zbQuiz.items.length * 100) + "%";
    document.getElementById("zbQuizDiagram").innerHTML = zbDiagramMarkup(item, set);
    document.getElementById("zbQuizSetLabel").textContent = zbSetTitle(set) + " · " + zbFamilyLabel(item, set);
    var options = [];
    if (zbQuiz.kind === "formula") {
      var correctFormula = item.algs[0];
      var distractors = shuffle(zbItemsForSet(set).filter(function (candidate) { return candidate.id !== item.id && candidate.algs[0] !== correctFormula; })).slice(0,3);
      options = [{key:item.id,text:correctFormula,correct:true}].concat(distractors.map(function (candidate) { return {key:candidate.id,text:candidate.algs[0],correct:false}; }));
      document.getElementById("zbQuizPrompt").textContent = "Chọn công thức đúng với hình.";
    } else {
      var wrongCases = shuffle(zbItemsForSet(set).filter(function (candidate) { return candidate.id !== item.id; })).slice(0,3);
      options = [{key:item.id,text:zbCaseLabel(item,set),correct:true}].concat(wrongCases.map(function (candidate) { return {key:candidate.id,text:zbCaseLabel(candidate,set),correct:false}; }));
      document.getElementById("zbQuizPrompt").textContent = "Case nào đang xuất hiện?";
    }
    options = shuffle(options);
    var grid = document.getElementById("zbQuizOptions");
    grid.innerHTML = options.map(function (option,index) {
      return '<button class="zb-quiz-option" type="button" data-zb-option="' + index + '" data-zb-answer="' + escapeHTML(option.key) + '" data-zb-correct="' + option.correct + '"><span>' + (index + 1) + '</span><code>' + escapeHTML(option.text) + '</code></button>';
    }).join("");
    grid.dataset.correct = item.id;
    document.getElementById("zbQuizFeedback").classList.add("hidden");
    document.getElementById("zbQuizNext").classList.add("hidden");
    document.getElementById("zbQuizStatus").textContent = "Chọn một đáp án.";
    zbQuiz.answered = false;
  }

  function chooseZbAnswer(button) {
    if (!zbQuiz || zbQuiz.answered) return;
    zbQuiz.answered = true;
    var correct = button.dataset.zbCorrect === "true";
    if (correct) zbQuiz.score += 1;
    else zbQuiz.wrong.push(zbQuiz.items[zbQuiz.index]);
    document.querySelectorAll(".zb-quiz-option").forEach(function (option) {
      option.disabled = true;
      if (option.dataset.zbCorrect === "true") option.classList.add("is-correct");
      else if (option === button) option.classList.add("is-wrong");
    });
    var item = zbQuiz.items[zbQuiz.index];
    var feedback = document.getElementById("zbQuizFeedback");
    feedback.innerHTML = (correct ? '<b>Chính xác ✓</b>' : '<b>Chưa đúng.</b> Đáp án: <strong>' + escapeHTML(zbCaseLabel(item,zbSet)) + '</strong>') + '<code>' + escapeHTML(item.algs[0]) + '</code>';
    feedback.classList.remove("hidden");
    document.getElementById("zbQuizStatus").textContent = correct ? "Đúng rồi, tiếp tục nhé." : "Ghi nhớ case này rồi sang câu tiếp.";
    document.getElementById("zbQuizNext").textContent = zbQuiz.index + 1 >= zbQuiz.items.length ? "Xem kết quả →" : "Câu tiếp →";
    document.getElementById("zbQuizNext").classList.remove("hidden");
  }

  function nextZbQuestion() {
    if (!zbQuiz) return;
    zbQuiz.index += 1;
    if (zbQuiz.index >= zbQuiz.items.length) {
      showZbQuizSummary();
      return;
    }
    renderZbQuizQuestion();
  }

  function showZbQuizSummary() {
    var summary = document.getElementById("zbQuizSummary");
    document.getElementById("zbQuizRun").classList.add("hidden");
    summary.classList.remove("hidden");
    var percent = Math.round(zbQuiz.score / zbQuiz.items.length * 100);
    summary.innerHTML = '<div class="eyebrow"><span class="eyebrow-line"></span> KẾT QUẢ LUYỆN ZB</div><strong>' + zbQuiz.score + ' / ' + zbQuiz.items.length + '</strong><p>' + percent + '% câu đúng' + (zbQuiz.wrong.length ? ' · ' + zbQuiz.wrong.length + ' case nên ôn lại' : ' · hoàn hảo!') + '</p>' + (zbQuiz.wrong.length ? '<div class="zb-wrong-review">' + zbQuiz.wrong.slice(0,12).map(function (item) { return '<span>' + escapeHTML(zbCaseLabel(item,zbSet)) + '</span>'; }).join("") + (zbQuiz.wrong.length > 12 ? '<small>và ' + (zbQuiz.wrong.length - 12) + ' case khác</small>' : '') + '</div>' : '') + '<button class="button button-primary" id="zbRetryQuiz" type="button">Luyện lượt mới ↻</button>';
    document.getElementById("zbRetryQuiz").addEventListener("click", startZbQuiz);
  }

  function createZbFullRound() {
    var zblsItems = ZB_SETS.zbls;
    var zbllItems = ZB_SETS.zbll;
    if (!zblsItems.length || !zbllItems.length) return;
    var zbls = zblsItems[Math.floor(Math.random() * zblsItems.length)];
    var zbll = zbllItems[Math.floor(Math.random() * zbllItems.length)];
    var zblsAlg = zbls.algs[0];
    var zbllAlg = zbll.algs[0];
    var setup = invertAlgorithm(zbllAlg) + " " + invertAlgorithm(zblsAlg);
    zbFullRound = {zbls:zbls,zbll:zbll,zblsAlg:zblsAlg,zbllAlg:zbllAlg,setup:setup};
    document.getElementById("zbFullZblsLabel").textContent = zbCaseLabel(zbls,"zbls");
    document.getElementById("zbFullZbllLabel").textContent = zbCaseLabel(zbll,"zbll");
    document.getElementById("zbFullDiagram").innerHTML = zbDiagramMarkupFromState(zbStateFromSetup(setup),"full");
    document.getElementById("zbFullSetup").textContent = setup;
    document.getElementById("zbFullSetup").classList.add("hidden");
    document.getElementById("zbShowFullSetup").textContent = "Hiện chuỗi setup";
    document.getElementById("zbFullZblsFormula").textContent = zblsAlg;
    document.getElementById("zbFullZblsFormula").classList.add("hidden");
    document.getElementById("zbFullZbllFormula").textContent = zbllAlg;
    document.getElementById("zbFullZbllFormula").classList.add("hidden");
    document.getElementById("zbFullStep1").classList.add("active");
    document.getElementById("zbFullStep2").classList.add("hidden");
    document.getElementById("zbContinueFull").disabled = true;
    document.getElementById("zbRevealZbls").textContent = "Hiện công thức ZBLS";
    document.getElementById("zbRevealZbll").textContent = "Hiện công thức ZBLL";
    document.getElementById("zbFullZbllDiagram").innerHTML = zbDiagramMarkupFromState(zbStateFromSetup(invertAlgorithm(zbllAlg)),"zbll");
  }

  function changeZbSetFromTab(event) {
    var tab = event.target.closest("[data-zb-set]");
    if (tab) setZbSet(tab.dataset.zbSet);
  }

  function changeZbViewFromTab(event) {
    var tab = event.target.closest("[data-zb-view]");
    if (tab) setZbView(tab.dataset.zbView);
  }

  document.querySelectorAll("[data-zb-set]").forEach(function (tab) { tab.addEventListener("click", changeZbSetFromTab); });
  document.querySelectorAll("[data-zb-view]").forEach(function (tab) { tab.addEventListener("click", changeZbViewFromTab); });
  document.getElementById("zbSearch").addEventListener("input", function () { zbShown = 36; renderZbLearn(); rebuildZbFlashDeck(false); });
  document.getElementById("zbGroupFilter").addEventListener("change", function () { zbGroup = this.value; zbShown = 36; renderZbLearn(); rebuildZbFlashDeck(false); });
  document.getElementById("zbToggleFormulas").addEventListener("click", function () { zbFormulaVisible = !zbFormulaVisible; renderZbLearn(); });
  document.getElementById("zbLoadMore").addEventListener("click", function () { zbShown += 36; renderZbLearn(); });
  document.getElementById("zbCaseGrid").addEventListener("click", function (event) {
    var masterButton = event.target.closest("[data-zb-master]");
    if (masterButton) {
      var item = zbItemsForSet(zbSet).find(function (caseItem) { return caseItem.id === masterButton.dataset.zbMaster; });
      if (item) zbToggleMaster(item,zbSet);
      return;
    }
    var copyButton = event.target.closest("[data-zb-copy]");
    if (copyButton) {
      copyText(copyButton.dataset.zbCopy);
      var oldText = copyButton.textContent;
      copyButton.textContent = "Đã sao chép ✓";
      window.setTimeout(function () { if (document.body.contains(copyButton)) copyButton.textContent = oldText; }, 1100);
    }
  });
  document.getElementById("zbShuffleFlash").addEventListener("click", function () { rebuildZbFlashDeck(true); });
  document.getElementById("zbFlashCard").addEventListener("click", function () { zbFlashFlipped = !zbFlashFlipped; renderZbFlashcard(); });
  document.getElementById("zbFlashReveal").addEventListener("click", function () { zbFlashFlipped = !zbFlashFlipped; renderZbFlashcard(); });
  document.getElementById("zbFlashPrevious").addEventListener("click", function () { moveZbFlashcard(-1); });
  document.getElementById("zbFlashNext").addEventListener("click", function () { moveZbFlashcard(1); });
  document.getElementById("zbFlashMaster").addEventListener("click", function () {
    if (zbFlashDeck[zbFlashIndex]) zbToggleMaster(zbFlashDeck[zbFlashIndex],zbSet);
  });
  document.getElementById("zbStartQuiz").addEventListener("click", startZbQuiz);
  document.getElementById("zbQuitQuiz").addEventListener("click", showZbQuizSetup);
  document.getElementById("zbQuizOptions").addEventListener("click", function (event) {
    var button = event.target.closest("[data-zb-option]");
    if (button) chooseZbAnswer(button);
  });
  document.getElementById("zbQuizNext").addEventListener("click", nextZbQuestion);
  document.getElementById("zbNewFull").addEventListener("click", createZbFullRound);
  document.getElementById("zbCopyFullSetup").addEventListener("click", function () {
    if (!zbFullRound) return;
    copyText(zbFullRound.setup);
    this.textContent = "Đã sao chép ✓";
    var button = this;
    window.setTimeout(function () { if (document.body.contains(button)) button.textContent = "Sao chép"; }, 1100);
  });
  document.getElementById("zbShowFullSetup").addEventListener("click", function () {
    var setup = document.getElementById("zbFullSetup");
    var hidden = setup.classList.toggle("hidden");
    this.textContent = hidden ? "Hiện chuỗi setup" : "Ẩn chuỗi setup";
  });
  document.getElementById("zbRevealZbls").addEventListener("click", function () {
    document.getElementById("zbFullZblsFormula").classList.remove("hidden");
    document.getElementById("zbContinueFull").disabled = false;
    this.textContent = "Đã hiện công thức ✓";
  });
  document.getElementById("zbContinueFull").addEventListener("click", function () {
    document.getElementById("zbFullStep1").classList.remove("active");
    document.getElementById("zbFullStep2").classList.remove("hidden");
    document.getElementById("zbFullStep2").classList.add("active");
  });
  document.getElementById("zbRevealZbll").addEventListener("click", function () {
    document.getElementById("zbFullZbllFormula").classList.remove("hidden");
    this.textContent = "Đã hiện công thức ✓";
  });
  document.addEventListener("keydown", function (event) {
    if (currentView !== "zb" || zbView !== "flashcards") return;
    if (event.target.tagName === "INPUT" || event.target.tagName === "SELECT") return;
    if (event.key === "ArrowLeft") { event.preventDefault(); moveZbFlashcard(-1); }
    else if (event.key === "ArrowRight") { event.preventDefault(); moveZbFlashcard(1); }
    else if (event.code === "Space") { event.preventDefault(); zbFlashFlipped = !zbFlashFlipped; renderZbFlashcard(); }
  });

  renderZbFilters();
  renderZbLearn();
  rebuildZbFlashDeck(false);
  renderZbProgress();
  createZbFullRound();

  renderGroupFilters();
  renderLearn();
  renderFlashGroupSelect();
  rebuildFlashDeck(false);
  newScramble();
  newCrossScramble();
  renderTimerStats();
  renderCrossTimerHistory();
  renderSavedScrambles();
  updateTimerMode();
  updateCrossTimerMode();
  updatePersonalStats();
})();
