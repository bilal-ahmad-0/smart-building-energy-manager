# Generated from SmartBuilding.g4 by ANTLR 4.13.1
from antlr4 import *
if "." in __name__:
    from .SmartBuildingParser import SmartBuildingParser
else:
    from SmartBuildingParser import SmartBuildingParser

# This class defines a complete generic visitor for a parse tree produced by SmartBuildingParser.

class SmartBuildingVisitor(ParseTreeVisitor):

    # Visit a parse tree produced by SmartBuildingParser#program.
    def visitProgram(self, ctx:SmartBuildingParser.ProgramContext):
        return self.visitChildren(ctx)


    # Visit a parse tree produced by SmartBuildingParser#ruleDecl.
    def visitRuleDecl(self, ctx:SmartBuildingParser.RuleDeclContext):
        return self.visitChildren(ctx)


    # Visit a parse tree produced by SmartBuildingParser#actionList.
    def visitActionList(self, ctx:SmartBuildingParser.ActionListContext):
        return self.visitChildren(ctx)


    # Visit a parse tree produced by SmartBuildingParser#action.
    def visitAction(self, ctx:SmartBuildingParser.ActionContext):
        return self.visitChildren(ctx)


    # Visit a parse tree produced by SmartBuildingParser#deviceName.
    def visitDeviceName(self, ctx:SmartBuildingParser.DeviceNameContext):
        return self.visitChildren(ctx)


    # Visit a parse tree produced by SmartBuildingParser#OrCond.
    def visitOrCond(self, ctx:SmartBuildingParser.OrCondContext):
        return self.visitChildren(ctx)


    # Visit a parse tree produced by SmartBuildingParser#AndCond.
    def visitAndCond(self, ctx:SmartBuildingParser.AndCondContext):
        return self.visitChildren(ctx)


    # Visit a parse tree produced by SmartBuildingParser#NotCond.
    def visitNotCond(self, ctx:SmartBuildingParser.NotCondContext):
        return self.visitChildren(ctx)


    # Visit a parse tree produced by SmartBuildingParser#CompareCond.
    def visitCompareCond(self, ctx:SmartBuildingParser.CompareCondContext):
        return self.visitChildren(ctx)


    # Visit a parse tree produced by SmartBuildingParser#ParenCond.
    def visitParenCond(self, ctx:SmartBuildingParser.ParenCondContext):
        return self.visitChildren(ctx)


    # Visit a parse tree produced by SmartBuildingParser#BoolCompare.
    def visitBoolCompare(self, ctx:SmartBuildingParser.BoolCompareContext):
        return self.visitChildren(ctx)


    # Visit a parse tree produced by SmartBuildingParser#NumCompare.
    def visitNumCompare(self, ctx:SmartBuildingParser.NumCompareContext):
        return self.visitChildren(ctx)


    # Visit a parse tree produced by SmartBuildingParser#numericVar.
    def visitNumericVar(self, ctx:SmartBuildingParser.NumericVarContext):
        return self.visitChildren(ctx)


    # Visit a parse tree produced by SmartBuildingParser#cmpOp.
    def visitCmpOp(self, ctx:SmartBuildingParser.CmpOpContext):
        return self.visitChildren(ctx)



del SmartBuildingParser