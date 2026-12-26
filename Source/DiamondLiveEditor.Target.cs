using UnrealBuildTool;

public class DiamondLiveEditorTarget : TargetRules
{
    public DiamondLiveEditorTarget(TargetInfo Target) : base(Target)
    {
        Type = TargetType.Editor;
        DefaultBuildSettings = BuildSettingsVersion.Latest;
        IncludeOrderVersion = EngineIncludeOrderVersion.Latest;
        ExtraModuleNames.Add("DiamondLive");
    }
}
