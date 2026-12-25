#!/usr/bin/env bash
# Plain-JVM tests for the Android-free logic (no JUnit, no Android runtime).
# Compiles Route/ProviderRouter/Model + the test harnesses and runs them.
# Model references org.json, so the local-maven JSON jar is on the classpath.
set -euo pipefail

TESTS_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
APP_SRC="$TESTS_DIR/../app/src/main/java/in/neotech/studylab/board/nativeapp"
JSON_JAR="$TESTS_DIR/../../android-toolchain/local-maven/org/json/json/20240303/json-20240303.jar"

# Prefer the bundled JDK 21, then JAVA_HOME, then PATH.
if [ -x "$TESTS_DIR/../../android-toolchain/jdk-21/bin/javac" ]; then
  JAVAC="$TESTS_DIR/../../android-toolchain/jdk-21/bin/javac"
  JAVA="$TESTS_DIR/../../android-toolchain/jdk-21/bin/java"
elif [ -n "${JAVA_HOME:-}" ] && [ -x "$JAVA_HOME/bin/javac" ]; then
  JAVAC="$JAVA_HOME/bin/javac"
  JAVA="$JAVA_HOME/bin/java"
else
  JAVAC="javac"
  JAVA="java"
fi

if [ ! -f "$JSON_JAR" ]; then
  echo "run-tests: org.json jar not found at $JSON_JAR" >&2
  exit 1
fi

OUT="$(mktemp -d)"
trap 'rm -rf "$OUT"' EXIT

"$JAVAC" -cp "$JSON_JAR" -d "$OUT" \
  "$APP_SRC/Route.java" \
  "$APP_SRC/ProviderRouter.java" \
  "$APP_SRC/Model.java" \
  "$APP_SRC/UpdateManager.java" \
  "$APP_SRC/AiClient.java" \
  "$APP_SRC/ConnectorProtocol.java" \
  "$TESTS_DIR/ProviderRouterTest.java" \
  "$TESTS_DIR/ModelTest.java" \
  "$TESTS_DIR/UpdateManagerTest.java" \
  "$TESTS_DIR/HarnessTest.java" \
  "$TESTS_DIR/ConnectorProtocolTest.java"

"$JAVA" -cp "$OUT:$JSON_JAR" ProviderRouterTest
"$JAVA" -cp "$OUT:$JSON_JAR" ModelTest
"$JAVA" -cp "$OUT:$JSON_JAR" UpdateManagerTest
"$JAVA" -cp "$OUT:$JSON_JAR" HarnessTest
"$JAVA" -cp "$OUT:$JSON_JAR" ConnectorProtocolTest
python3 "$TESTS_DIR/touch-routing-test.py" > /dev/null && echo "touch-routing: ALL PASS"
python3 "$TESTS_DIR/board-audit-test.py" > /dev/null && echo "board-audit: ALL PASS"
python3 "$TESTS_DIR/assist-board-audit-test.py"
echo "run-tests: ALL TEST SUITES PASSED"
