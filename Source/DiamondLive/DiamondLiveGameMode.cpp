#include "DiamondLiveGameMode.h"
#include "AtBatPawn.h"

ADiamondLiveGameMode::ADiamondLiveGameMode()
{
    DefaultPawnClass = AAtBatPawn::StaticClass();
}
