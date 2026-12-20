/*
 * SmartBuilding automation DSL.
 *
 *   RULE HotOccupiedRoom {
 *     WHEN occupancy == true AND temperature > 28
 *     THEN ac ON, fan ON;
 *   }
 *
 * Operator precedence (tightest first): NOT, AND, OR; parentheses override.
 * Rules listed earlier in the program have higher priority.
 */
grammar SmartBuilding;

program : ruleDecl* EOF ;

ruleDecl : RULE ruleName=IDENT '{' WHEN condition THEN actionList ';' '}' ;

actionList : action (',' action)* ;

action : deviceName state=(ON | OFF) ;

deviceName : LIGHTS | FAN | AC ;

condition
    : NOT condition                    # NotCond
    | condition AND condition          # AndCond
    | condition OR condition           # OrCond
    | '(' condition ')'                # ParenCond
    | comparison                       # CompareCond
    ;

comparison
    : OCCUPANCY op=(EQ | NEQ) value=(TRUE | FALSE)   # BoolCompare
    | var=numericVar op=cmpOp value=NUMBER            # NumCompare
    ;

numericVar : TEMPERATURE | TARGET | LOAD | POWER ;

cmpOp : EQ | NEQ | LT | LE | GT | GE ;

// ---- lexer ----
RULE        : 'RULE' ;
WHEN        : 'WHEN' ;
THEN        : 'THEN' ;
AND         : 'AND' ;
OR          : 'OR' ;
NOT         : 'NOT' ;
ON          : 'ON' ;
OFF         : 'OFF' ;
TRUE        : 'true' ;
FALSE       : 'false' ;
OCCUPANCY   : 'occupancy' ;
TEMPERATURE : 'temperature' ;
TARGET      : 'target' ;
LOAD        : 'load' ;
POWER       : 'power' ;
LIGHTS      : 'lights' ;
FAN         : 'fan' ;
AC          : 'ac' ;
EQ  : '==' ;
NEQ : '!=' ;
LE  : '<=' ;
GE  : '>=' ;
LT  : '<' ;
GT  : '>' ;
NUMBER : '-'? [0-9]+ ('.' [0-9]+)? ;
IDENT  : [A-Za-z_] [A-Za-z_0-9]* ;
LINE_COMMENT  : '//' ~[\r\n]* -> skip ;
BLOCK_COMMENT : '/*' .*? '*/' -> skip ;
WS : [ \t\r\n]+ -> skip ;
