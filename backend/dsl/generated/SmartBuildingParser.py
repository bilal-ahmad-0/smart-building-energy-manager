# Generated from SmartBuilding.g4 by ANTLR 4.13.1
# encoding: utf-8
from antlr4 import *
from io import StringIO
import sys
if sys.version_info[1] > 5:
	from typing import TextIO
else:
	from typing.io import TextIO

def serializedATN():
    return [
        4,1,35,84,2,0,7,0,2,1,7,1,2,2,7,2,2,3,7,3,2,4,7,4,2,5,7,5,2,6,7,
        6,2,7,7,7,2,8,7,8,1,0,5,0,20,8,0,10,0,12,0,23,9,0,1,0,1,0,1,1,1,
        1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,2,1,2,1,2,5,2,40,8,2,10,2,12,
        2,43,9,2,1,3,1,3,1,3,1,4,1,4,1,5,1,5,1,5,1,5,1,5,1,5,1,5,1,5,3,5,
        58,8,5,1,5,1,5,1,5,1,5,1,5,1,5,5,5,66,8,5,10,5,12,5,69,9,5,1,6,1,
        6,1,6,1,6,1,6,1,6,1,6,3,6,78,8,6,1,7,1,7,1,8,1,8,1,8,0,1,10,9,0,
        2,4,6,8,10,12,14,16,0,6,1,0,13,14,1,0,22,24,1,0,25,26,1,0,15,16,
        1,0,18,21,1,0,25,30,81,0,21,1,0,0,0,2,26,1,0,0,0,4,36,1,0,0,0,6,
        44,1,0,0,0,8,47,1,0,0,0,10,57,1,0,0,0,12,77,1,0,0,0,14,79,1,0,0,
        0,16,81,1,0,0,0,18,20,3,2,1,0,19,18,1,0,0,0,20,23,1,0,0,0,21,19,
        1,0,0,0,21,22,1,0,0,0,22,24,1,0,0,0,23,21,1,0,0,0,24,25,5,0,0,1,
        25,1,1,0,0,0,26,27,5,7,0,0,27,28,5,32,0,0,28,29,5,1,0,0,29,30,5,
        8,0,0,30,31,3,10,5,0,31,32,5,9,0,0,32,33,3,4,2,0,33,34,5,2,0,0,34,
        35,5,3,0,0,35,3,1,0,0,0,36,41,3,6,3,0,37,38,5,4,0,0,38,40,3,6,3,
        0,39,37,1,0,0,0,40,43,1,0,0,0,41,39,1,0,0,0,41,42,1,0,0,0,42,5,1,
        0,0,0,43,41,1,0,0,0,44,45,3,8,4,0,45,46,7,0,0,0,46,7,1,0,0,0,47,
        48,7,1,0,0,48,9,1,0,0,0,49,50,6,5,-1,0,50,51,5,12,0,0,51,58,3,10,
        5,5,52,53,5,5,0,0,53,54,3,10,5,0,54,55,5,6,0,0,55,58,1,0,0,0,56,
        58,3,12,6,0,57,49,1,0,0,0,57,52,1,0,0,0,57,56,1,0,0,0,58,67,1,0,
        0,0,59,60,10,4,0,0,60,61,5,10,0,0,61,66,3,10,5,5,62,63,10,3,0,0,
        63,64,5,11,0,0,64,66,3,10,5,4,65,59,1,0,0,0,65,62,1,0,0,0,66,69,
        1,0,0,0,67,65,1,0,0,0,67,68,1,0,0,0,68,11,1,0,0,0,69,67,1,0,0,0,
        70,71,5,17,0,0,71,72,7,2,0,0,72,78,7,3,0,0,73,74,3,14,7,0,74,75,
        3,16,8,0,75,76,5,31,0,0,76,78,1,0,0,0,77,70,1,0,0,0,77,73,1,0,0,
        0,78,13,1,0,0,0,79,80,7,4,0,0,80,15,1,0,0,0,81,82,7,5,0,0,82,17,
        1,0,0,0,6,21,41,57,65,67,77
    ]

class SmartBuildingParser ( Parser ):

    grammarFileName = "SmartBuilding.g4"

    atn = ATNDeserializer().deserialize(serializedATN())

    decisionsToDFA = [ DFA(ds, i) for i, ds in enumerate(atn.decisionToState) ]

    sharedContextCache = PredictionContextCache()

    literalNames = [ "<INVALID>", "'{'", "';'", "'}'", "','", "'('", "')'", 
                     "'RULE'", "'WHEN'", "'THEN'", "'AND'", "'OR'", "'NOT'", 
                     "'ON'", "'OFF'", "'true'", "'false'", "'occupancy'", 
                     "'temperature'", "'target'", "'load'", "'power'", "'lights'", 
                     "'fan'", "'ac'", "'=='", "'!='", "'<='", "'>='", "'<'", 
                     "'>'" ]

    symbolicNames = [ "<INVALID>", "<INVALID>", "<INVALID>", "<INVALID>", 
                      "<INVALID>", "<INVALID>", "<INVALID>", "RULE", "WHEN", 
                      "THEN", "AND", "OR", "NOT", "ON", "OFF", "TRUE", "FALSE", 
                      "OCCUPANCY", "TEMPERATURE", "TARGET", "LOAD", "POWER", 
                      "LIGHTS", "FAN", "AC", "EQ", "NEQ", "LE", "GE", "LT", 
                      "GT", "NUMBER", "IDENT", "LINE_COMMENT", "BLOCK_COMMENT", 
                      "WS" ]

    RULE_program = 0
    RULE_ruleDecl = 1
    RULE_actionList = 2
    RULE_action = 3
    RULE_deviceName = 4
    RULE_condition = 5
    RULE_comparison = 6
    RULE_numericVar = 7
    RULE_cmpOp = 8

    ruleNames =  [ "program", "ruleDecl", "actionList", "action", "deviceName", 
                   "condition", "comparison", "numericVar", "cmpOp" ]

    EOF = Token.EOF
    T__0=1
    T__1=2
    T__2=3
    T__3=4
    T__4=5
    T__5=6
    RULE=7
    WHEN=8
    THEN=9
    AND=10
    OR=11
    NOT=12
    ON=13
    OFF=14
    TRUE=15
    FALSE=16
    OCCUPANCY=17
    TEMPERATURE=18
    TARGET=19
    LOAD=20
    POWER=21
    LIGHTS=22
    FAN=23
    AC=24
    EQ=25
    NEQ=26
    LE=27
    GE=28
    LT=29
    GT=30
    NUMBER=31
    IDENT=32
    LINE_COMMENT=33
    BLOCK_COMMENT=34
    WS=35

    def __init__(self, input:TokenStream, output:TextIO = sys.stdout):
        super().__init__(input, output)
        self.checkVersion("4.13.1")
        self._interp = ParserATNSimulator(self, self.atn, self.decisionsToDFA, self.sharedContextCache)
        self._predicates = None




    class ProgramContext(ParserRuleContext):
        __slots__ = 'parser'

        def __init__(self, parser, parent:ParserRuleContext=None, invokingState:int=-1):
            super().__init__(parent, invokingState)
            self.parser = parser

        def EOF(self):
            return self.getToken(SmartBuildingParser.EOF, 0)

        def ruleDecl(self, i:int=None):
            if i is None:
                return self.getTypedRuleContexts(SmartBuildingParser.RuleDeclContext)
            else:
                return self.getTypedRuleContext(SmartBuildingParser.RuleDeclContext,i)


        def getRuleIndex(self):
            return SmartBuildingParser.RULE_program

        def accept(self, visitor:ParseTreeVisitor):
            if hasattr( visitor, "visitProgram" ):
                return visitor.visitProgram(self)
            else:
                return visitor.visitChildren(self)




    def program(self):

        localctx = SmartBuildingParser.ProgramContext(self, self._ctx, self.state)
        self.enterRule(localctx, 0, self.RULE_program)
        self._la = 0 # Token type
        try:
            self.enterOuterAlt(localctx, 1)
            self.state = 21
            self._errHandler.sync(self)
            _la = self._input.LA(1)
            while _la==7:
                self.state = 18
                self.ruleDecl()
                self.state = 23
                self._errHandler.sync(self)
                _la = self._input.LA(1)

            self.state = 24
            self.match(SmartBuildingParser.EOF)
        except RecognitionException as re:
            localctx.exception = re
            self._errHandler.reportError(self, re)
            self._errHandler.recover(self, re)
        finally:
            self.exitRule()
        return localctx


    class RuleDeclContext(ParserRuleContext):
        __slots__ = 'parser'

        def __init__(self, parser, parent:ParserRuleContext=None, invokingState:int=-1):
            super().__init__(parent, invokingState)
            self.parser = parser
            self.ruleName = None # Token

        def RULE(self):
            return self.getToken(SmartBuildingParser.RULE, 0)

        def WHEN(self):
            return self.getToken(SmartBuildingParser.WHEN, 0)

        def condition(self):
            return self.getTypedRuleContext(SmartBuildingParser.ConditionContext,0)


        def THEN(self):
            return self.getToken(SmartBuildingParser.THEN, 0)

        def actionList(self):
            return self.getTypedRuleContext(SmartBuildingParser.ActionListContext,0)


        def IDENT(self):
            return self.getToken(SmartBuildingParser.IDENT, 0)

        def getRuleIndex(self):
            return SmartBuildingParser.RULE_ruleDecl

        def accept(self, visitor:ParseTreeVisitor):
            if hasattr( visitor, "visitRuleDecl" ):
                return visitor.visitRuleDecl(self)
            else:
                return visitor.visitChildren(self)




    def ruleDecl(self):

        localctx = SmartBuildingParser.RuleDeclContext(self, self._ctx, self.state)
        self.enterRule(localctx, 2, self.RULE_ruleDecl)
        try:
            self.enterOuterAlt(localctx, 1)
            self.state = 26
            self.match(SmartBuildingParser.RULE)
            self.state = 27
            localctx.ruleName = self.match(SmartBuildingParser.IDENT)
            self.state = 28
            self.match(SmartBuildingParser.T__0)
            self.state = 29
            self.match(SmartBuildingParser.WHEN)
            self.state = 30
            self.condition(0)
            self.state = 31
            self.match(SmartBuildingParser.THEN)
            self.state = 32
            self.actionList()
            self.state = 33
            self.match(SmartBuildingParser.T__1)
            self.state = 34
            self.match(SmartBuildingParser.T__2)
        except RecognitionException as re:
            localctx.exception = re
            self._errHandler.reportError(self, re)
            self._errHandler.recover(self, re)
        finally:
            self.exitRule()
        return localctx


    class ActionListContext(ParserRuleContext):
        __slots__ = 'parser'

        def __init__(self, parser, parent:ParserRuleContext=None, invokingState:int=-1):
            super().__init__(parent, invokingState)
            self.parser = parser

        def action(self, i:int=None):
            if i is None:
                return self.getTypedRuleContexts(SmartBuildingParser.ActionContext)
            else:
                return self.getTypedRuleContext(SmartBuildingParser.ActionContext,i)


        def getRuleIndex(self):
            return SmartBuildingParser.RULE_actionList

        def accept(self, visitor:ParseTreeVisitor):
            if hasattr( visitor, "visitActionList" ):
                return visitor.visitActionList(self)
            else:
                return visitor.visitChildren(self)




    def actionList(self):

        localctx = SmartBuildingParser.ActionListContext(self, self._ctx, self.state)
        self.enterRule(localctx, 4, self.RULE_actionList)
        self._la = 0 # Token type
        try:
            self.enterOuterAlt(localctx, 1)
            self.state = 36
            self.action()
            self.state = 41
            self._errHandler.sync(self)
            _la = self._input.LA(1)
            while _la==4:
                self.state = 37
                self.match(SmartBuildingParser.T__3)
                self.state = 38
                self.action()
                self.state = 43
                self._errHandler.sync(self)
                _la = self._input.LA(1)

        except RecognitionException as re:
            localctx.exception = re
            self._errHandler.reportError(self, re)
            self._errHandler.recover(self, re)
        finally:
            self.exitRule()
        return localctx


    class ActionContext(ParserRuleContext):
        __slots__ = 'parser'

        def __init__(self, parser, parent:ParserRuleContext=None, invokingState:int=-1):
            super().__init__(parent, invokingState)
            self.parser = parser
            self.state = None # Token

        def deviceName(self):
            return self.getTypedRuleContext(SmartBuildingParser.DeviceNameContext,0)


        def ON(self):
            return self.getToken(SmartBuildingParser.ON, 0)

        def OFF(self):
            return self.getToken(SmartBuildingParser.OFF, 0)

        def getRuleIndex(self):
            return SmartBuildingParser.RULE_action

        def accept(self, visitor:ParseTreeVisitor):
            if hasattr( visitor, "visitAction" ):
                return visitor.visitAction(self)
            else:
                return visitor.visitChildren(self)




    def action(self):

        localctx = SmartBuildingParser.ActionContext(self, self._ctx, self.state)
        self.enterRule(localctx, 6, self.RULE_action)
        self._la = 0 # Token type
        try:
            self.enterOuterAlt(localctx, 1)
            self.state = 44
            self.deviceName()
            self.state = 45
            localctx.state = self._input.LT(1)
            _la = self._input.LA(1)
            if not(_la==13 or _la==14):
                localctx.state = self._errHandler.recoverInline(self)
            else:
                self._errHandler.reportMatch(self)
                self.consume()
        except RecognitionException as re:
            localctx.exception = re
            self._errHandler.reportError(self, re)
            self._errHandler.recover(self, re)
        finally:
            self.exitRule()
        return localctx


    class DeviceNameContext(ParserRuleContext):
        __slots__ = 'parser'

        def __init__(self, parser, parent:ParserRuleContext=None, invokingState:int=-1):
            super().__init__(parent, invokingState)
            self.parser = parser

        def LIGHTS(self):
            return self.getToken(SmartBuildingParser.LIGHTS, 0)

        def FAN(self):
            return self.getToken(SmartBuildingParser.FAN, 0)

        def AC(self):
            return self.getToken(SmartBuildingParser.AC, 0)

        def getRuleIndex(self):
            return SmartBuildingParser.RULE_deviceName

        def accept(self, visitor:ParseTreeVisitor):
            if hasattr( visitor, "visitDeviceName" ):
                return visitor.visitDeviceName(self)
            else:
                return visitor.visitChildren(self)




    def deviceName(self):

        localctx = SmartBuildingParser.DeviceNameContext(self, self._ctx, self.state)
        self.enterRule(localctx, 8, self.RULE_deviceName)
        self._la = 0 # Token type
        try:
            self.enterOuterAlt(localctx, 1)
            self.state = 47
            _la = self._input.LA(1)
            if not((((_la) & ~0x3f) == 0 and ((1 << _la) & 29360128) != 0)):
                self._errHandler.recoverInline(self)
            else:
                self._errHandler.reportMatch(self)
                self.consume()
        except RecognitionException as re:
            localctx.exception = re
            self._errHandler.reportError(self, re)
            self._errHandler.recover(self, re)
        finally:
            self.exitRule()
        return localctx


    class ConditionContext(ParserRuleContext):
        __slots__ = 'parser'

        def __init__(self, parser, parent:ParserRuleContext=None, invokingState:int=-1):
            super().__init__(parent, invokingState)
            self.parser = parser


        def getRuleIndex(self):
            return SmartBuildingParser.RULE_condition

     
        def copyFrom(self, ctx:ParserRuleContext):
            super().copyFrom(ctx)


    class OrCondContext(ConditionContext):

        def __init__(self, parser, ctx:ParserRuleContext): # actually a SmartBuildingParser.ConditionContext
            super().__init__(parser)
            self.copyFrom(ctx)

        def condition(self, i:int=None):
            if i is None:
                return self.getTypedRuleContexts(SmartBuildingParser.ConditionContext)
            else:
                return self.getTypedRuleContext(SmartBuildingParser.ConditionContext,i)

        def OR(self):
            return self.getToken(SmartBuildingParser.OR, 0)

        def accept(self, visitor:ParseTreeVisitor):
            if hasattr( visitor, "visitOrCond" ):
                return visitor.visitOrCond(self)
            else:
                return visitor.visitChildren(self)


    class AndCondContext(ConditionContext):

        def __init__(self, parser, ctx:ParserRuleContext): # actually a SmartBuildingParser.ConditionContext
            super().__init__(parser)
            self.copyFrom(ctx)

        def condition(self, i:int=None):
            if i is None:
                return self.getTypedRuleContexts(SmartBuildingParser.ConditionContext)
            else:
                return self.getTypedRuleContext(SmartBuildingParser.ConditionContext,i)

        def AND(self):
            return self.getToken(SmartBuildingParser.AND, 0)

        def accept(self, visitor:ParseTreeVisitor):
            if hasattr( visitor, "visitAndCond" ):
                return visitor.visitAndCond(self)
            else:
                return visitor.visitChildren(self)


    class NotCondContext(ConditionContext):

        def __init__(self, parser, ctx:ParserRuleContext): # actually a SmartBuildingParser.ConditionContext
            super().__init__(parser)
            self.copyFrom(ctx)

        def NOT(self):
            return self.getToken(SmartBuildingParser.NOT, 0)
        def condition(self):
            return self.getTypedRuleContext(SmartBuildingParser.ConditionContext,0)


        def accept(self, visitor:ParseTreeVisitor):
            if hasattr( visitor, "visitNotCond" ):
                return visitor.visitNotCond(self)
            else:
                return visitor.visitChildren(self)


    class CompareCondContext(ConditionContext):

        def __init__(self, parser, ctx:ParserRuleContext): # actually a SmartBuildingParser.ConditionContext
            super().__init__(parser)
            self.copyFrom(ctx)

        def comparison(self):
            return self.getTypedRuleContext(SmartBuildingParser.ComparisonContext,0)


        def accept(self, visitor:ParseTreeVisitor):
            if hasattr( visitor, "visitCompareCond" ):
                return visitor.visitCompareCond(self)
            else:
                return visitor.visitChildren(self)


    class ParenCondContext(ConditionContext):

        def __init__(self, parser, ctx:ParserRuleContext): # actually a SmartBuildingParser.ConditionContext
            super().__init__(parser)
            self.copyFrom(ctx)

        def condition(self):
            return self.getTypedRuleContext(SmartBuildingParser.ConditionContext,0)


        def accept(self, visitor:ParseTreeVisitor):
            if hasattr( visitor, "visitParenCond" ):
                return visitor.visitParenCond(self)
            else:
                return visitor.visitChildren(self)



    def condition(self, _p:int=0):
        _parentctx = self._ctx
        _parentState = self.state
        localctx = SmartBuildingParser.ConditionContext(self, self._ctx, _parentState)
        _prevctx = localctx
        _startState = 10
        self.enterRecursionRule(localctx, 10, self.RULE_condition, _p)
        try:
            self.enterOuterAlt(localctx, 1)
            self.state = 57
            self._errHandler.sync(self)
            token = self._input.LA(1)
            if token in [12]:
                localctx = SmartBuildingParser.NotCondContext(self, localctx)
                self._ctx = localctx
                _prevctx = localctx

                self.state = 50
                self.match(SmartBuildingParser.NOT)
                self.state = 51
                self.condition(5)
                pass
            elif token in [5]:
                localctx = SmartBuildingParser.ParenCondContext(self, localctx)
                self._ctx = localctx
                _prevctx = localctx
                self.state = 52
                self.match(SmartBuildingParser.T__4)
                self.state = 53
                self.condition(0)
                self.state = 54
                self.match(SmartBuildingParser.T__5)
                pass
            elif token in [17, 18, 19, 20, 21]:
                localctx = SmartBuildingParser.CompareCondContext(self, localctx)
                self._ctx = localctx
                _prevctx = localctx
                self.state = 56
                self.comparison()
                pass
            else:
                raise NoViableAltException(self)

            self._ctx.stop = self._input.LT(-1)
            self.state = 67
            self._errHandler.sync(self)
            _alt = self._interp.adaptivePredict(self._input,4,self._ctx)
            while _alt!=2 and _alt!=ATN.INVALID_ALT_NUMBER:
                if _alt==1:
                    if self._parseListeners is not None:
                        self.triggerExitRuleEvent()
                    _prevctx = localctx
                    self.state = 65
                    self._errHandler.sync(self)
                    la_ = self._interp.adaptivePredict(self._input,3,self._ctx)
                    if la_ == 1:
                        localctx = SmartBuildingParser.AndCondContext(self, SmartBuildingParser.ConditionContext(self, _parentctx, _parentState))
                        self.pushNewRecursionContext(localctx, _startState, self.RULE_condition)
                        self.state = 59
                        if not self.precpred(self._ctx, 4):
                            from antlr4.error.Errors import FailedPredicateException
                            raise FailedPredicateException(self, "self.precpred(self._ctx, 4)")
                        self.state = 60
                        self.match(SmartBuildingParser.AND)
                        self.state = 61
                        self.condition(5)
                        pass

                    elif la_ == 2:
                        localctx = SmartBuildingParser.OrCondContext(self, SmartBuildingParser.ConditionContext(self, _parentctx, _parentState))
                        self.pushNewRecursionContext(localctx, _startState, self.RULE_condition)
                        self.state = 62
                        if not self.precpred(self._ctx, 3):
                            from antlr4.error.Errors import FailedPredicateException
                            raise FailedPredicateException(self, "self.precpred(self._ctx, 3)")
                        self.state = 63
                        self.match(SmartBuildingParser.OR)
                        self.state = 64
                        self.condition(4)
                        pass

             
                self.state = 69
                self._errHandler.sync(self)
                _alt = self._interp.adaptivePredict(self._input,4,self._ctx)

        except RecognitionException as re:
            localctx.exception = re
            self._errHandler.reportError(self, re)
            self._errHandler.recover(self, re)
        finally:
            self.unrollRecursionContexts(_parentctx)
        return localctx


    class ComparisonContext(ParserRuleContext):
        __slots__ = 'parser'

        def __init__(self, parser, parent:ParserRuleContext=None, invokingState:int=-1):
            super().__init__(parent, invokingState)
            self.parser = parser


        def getRuleIndex(self):
            return SmartBuildingParser.RULE_comparison

     
        def copyFrom(self, ctx:ParserRuleContext):
            super().copyFrom(ctx)



    class BoolCompareContext(ComparisonContext):

        def __init__(self, parser, ctx:ParserRuleContext): # actually a SmartBuildingParser.ComparisonContext
            super().__init__(parser)
            self.op = None # Token
            self.value = None # Token
            self.copyFrom(ctx)

        def OCCUPANCY(self):
            return self.getToken(SmartBuildingParser.OCCUPANCY, 0)
        def EQ(self):
            return self.getToken(SmartBuildingParser.EQ, 0)
        def NEQ(self):
            return self.getToken(SmartBuildingParser.NEQ, 0)
        def TRUE(self):
            return self.getToken(SmartBuildingParser.TRUE, 0)
        def FALSE(self):
            return self.getToken(SmartBuildingParser.FALSE, 0)

        def accept(self, visitor:ParseTreeVisitor):
            if hasattr( visitor, "visitBoolCompare" ):
                return visitor.visitBoolCompare(self)
            else:
                return visitor.visitChildren(self)


    class NumCompareContext(ComparisonContext):

        def __init__(self, parser, ctx:ParserRuleContext): # actually a SmartBuildingParser.ComparisonContext
            super().__init__(parser)
            self.var = None # NumericVarContext
            self.op = None # CmpOpContext
            self.value = None # Token
            self.copyFrom(ctx)

        def numericVar(self):
            return self.getTypedRuleContext(SmartBuildingParser.NumericVarContext,0)

        def cmpOp(self):
            return self.getTypedRuleContext(SmartBuildingParser.CmpOpContext,0)

        def NUMBER(self):
            return self.getToken(SmartBuildingParser.NUMBER, 0)

        def accept(self, visitor:ParseTreeVisitor):
            if hasattr( visitor, "visitNumCompare" ):
                return visitor.visitNumCompare(self)
            else:
                return visitor.visitChildren(self)



    def comparison(self):

        localctx = SmartBuildingParser.ComparisonContext(self, self._ctx, self.state)
        self.enterRule(localctx, 12, self.RULE_comparison)
        self._la = 0 # Token type
        try:
            self.state = 77
            self._errHandler.sync(self)
            token = self._input.LA(1)
            if token in [17]:
                localctx = SmartBuildingParser.BoolCompareContext(self, localctx)
                self.enterOuterAlt(localctx, 1)
                self.state = 70
                self.match(SmartBuildingParser.OCCUPANCY)
                self.state = 71
                localctx.op = self._input.LT(1)
                _la = self._input.LA(1)
                if not(_la==25 or _la==26):
                    localctx.op = self._errHandler.recoverInline(self)
                else:
                    self._errHandler.reportMatch(self)
                    self.consume()
                self.state = 72
                localctx.value = self._input.LT(1)
                _la = self._input.LA(1)
                if not(_la==15 or _la==16):
                    localctx.value = self._errHandler.recoverInline(self)
                else:
                    self._errHandler.reportMatch(self)
                    self.consume()
                pass
            elif token in [18, 19, 20, 21]:
                localctx = SmartBuildingParser.NumCompareContext(self, localctx)
                self.enterOuterAlt(localctx, 2)
                self.state = 73
                localctx.var = self.numericVar()
                self.state = 74
                localctx.op = self.cmpOp()
                self.state = 75
                localctx.value = self.match(SmartBuildingParser.NUMBER)
                pass
            else:
                raise NoViableAltException(self)

        except RecognitionException as re:
            localctx.exception = re
            self._errHandler.reportError(self, re)
            self._errHandler.recover(self, re)
        finally:
            self.exitRule()
        return localctx


    class NumericVarContext(ParserRuleContext):
        __slots__ = 'parser'

        def __init__(self, parser, parent:ParserRuleContext=None, invokingState:int=-1):
            super().__init__(parent, invokingState)
            self.parser = parser

        def TEMPERATURE(self):
            return self.getToken(SmartBuildingParser.TEMPERATURE, 0)

        def TARGET(self):
            return self.getToken(SmartBuildingParser.TARGET, 0)

        def LOAD(self):
            return self.getToken(SmartBuildingParser.LOAD, 0)

        def POWER(self):
            return self.getToken(SmartBuildingParser.POWER, 0)

        def getRuleIndex(self):
            return SmartBuildingParser.RULE_numericVar

        def accept(self, visitor:ParseTreeVisitor):
            if hasattr( visitor, "visitNumericVar" ):
                return visitor.visitNumericVar(self)
            else:
                return visitor.visitChildren(self)




    def numericVar(self):

        localctx = SmartBuildingParser.NumericVarContext(self, self._ctx, self.state)
        self.enterRule(localctx, 14, self.RULE_numericVar)
        self._la = 0 # Token type
        try:
            self.enterOuterAlt(localctx, 1)
            self.state = 79
            _la = self._input.LA(1)
            if not((((_la) & ~0x3f) == 0 and ((1 << _la) & 3932160) != 0)):
                self._errHandler.recoverInline(self)
            else:
                self._errHandler.reportMatch(self)
                self.consume()
        except RecognitionException as re:
            localctx.exception = re
            self._errHandler.reportError(self, re)
            self._errHandler.recover(self, re)
        finally:
            self.exitRule()
        return localctx


    class CmpOpContext(ParserRuleContext):
        __slots__ = 'parser'

        def __init__(self, parser, parent:ParserRuleContext=None, invokingState:int=-1):
            super().__init__(parent, invokingState)
            self.parser = parser

        def EQ(self):
            return self.getToken(SmartBuildingParser.EQ, 0)

        def NEQ(self):
            return self.getToken(SmartBuildingParser.NEQ, 0)

        def LT(self):
            return self.getToken(SmartBuildingParser.LT, 0)

        def LE(self):
            return self.getToken(SmartBuildingParser.LE, 0)

        def GT(self):
            return self.getToken(SmartBuildingParser.GT, 0)

        def GE(self):
            return self.getToken(SmartBuildingParser.GE, 0)

        def getRuleIndex(self):
            return SmartBuildingParser.RULE_cmpOp

        def accept(self, visitor:ParseTreeVisitor):
            if hasattr( visitor, "visitCmpOp" ):
                return visitor.visitCmpOp(self)
            else:
                return visitor.visitChildren(self)




    def cmpOp(self):

        localctx = SmartBuildingParser.CmpOpContext(self, self._ctx, self.state)
        self.enterRule(localctx, 16, self.RULE_cmpOp)
        self._la = 0 # Token type
        try:
            self.enterOuterAlt(localctx, 1)
            self.state = 81
            _la = self._input.LA(1)
            if not((((_la) & ~0x3f) == 0 and ((1 << _la) & 2113929216) != 0)):
                self._errHandler.recoverInline(self)
            else:
                self._errHandler.reportMatch(self)
                self.consume()
        except RecognitionException as re:
            localctx.exception = re
            self._errHandler.reportError(self, re)
            self._errHandler.recover(self, re)
        finally:
            self.exitRule()
        return localctx



    def sempred(self, localctx:RuleContext, ruleIndex:int, predIndex:int):
        if self._predicates == None:
            self._predicates = dict()
        self._predicates[5] = self.condition_sempred
        pred = self._predicates.get(ruleIndex, None)
        if pred is None:
            raise Exception("No predicate with index:" + str(ruleIndex))
        else:
            return pred(localctx, predIndex)

    def condition_sempred(self, localctx:ConditionContext, predIndex:int):
            if predIndex == 0:
                return self.precpred(self._ctx, 4)
         

            if predIndex == 1:
                return self.precpred(self._ctx, 3)
         




