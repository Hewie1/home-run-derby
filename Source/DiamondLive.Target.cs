using UnrealBuildTool;
using System.Collections.Generic;

public class DiamondLiveTarget : TargetRules
{
    public DiamondLiveTarget(TargetInfo Target) : base(Target)
    {
        Type = TargetType.Game;
        DefaultBuildSettings = BuildSettingsVersion.Latest;
        IncludeOrderVersion = EngineIncludeOrderVersion.Latest;
        ExtraModuleNames.Add("DiamondLive");
    }
}
