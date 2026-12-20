The generated ANTLR files in `generated/` are committed, so Java is NOT needed to run the project.
To regenerate after editing `SmartBuilding.g4` (needs Java 11+ and an ANTLR 4.13.2 jar):

    cd backend/dsl
    java -jar antlr-4.13.2-complete.jar -Dlanguage=Python3 -visitor -no-listener -o generated SmartBuilding.g4

(`pip install antlr4-tools` then `antlr4 -Dlanguage=Python3 -visitor -no-listener -o generated SmartBuilding.g4` also works.)
The runtime must stay `antlr4-python3-runtime==4.13.2` to match the generated code.
